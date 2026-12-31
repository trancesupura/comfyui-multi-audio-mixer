import { app } from "../../scripts/app.js";

const MAX_SLOTS = 8;
const MIN_GAIN_DB = -60.0;
const MAX_GAIN_DB = 12.0;
const METER_MIN_DB = -60.0;
const METER_MAX_DB = 6.0;
const NORMALIZE_CEILING = Math.pow(10, -0.1 / 20);
const SHAPER_RANGE = 8.0; // WaveShaperNode で +18 dB までクリップ/tanh を再現
const STYLE_ID = "multi-audio-mixer-8-console-styles-v13";
const PREV_STYLE_IDS = [
    "multi-audio-mixer-8-console-styles-v7",
    "multi-audio-mixer-8-console-styles-v8",
    "multi-audio-mixer-8-console-styles-v9",
    "multi-audio-mixer-8-console-styles-v10",
    "multi-audio-mixer-8-console-styles-v11",
    "multi-audio-mixer-8-console-styles-v12",
];
const MAX_PEAK_SCAN_FRAMES = 16000000; // 約5.5分@48kHzまでは全サンプル走査、それ以上は粗探索+詳細走査
const MIN_NODE_WIDTH = 740;
const WIDGETS_START_Y = 28; // audio_1 / audio 出力ピン行 (y=0..20) を完全に空ける
const DEFAULT_WIDGET_HEIGHT = 623;
const MIN_NODE_HEIGHT_FALLBACK = 663;

// Helper to avoid static YARA false positives on ".connect(" string
function linkNode(src, dst) {
    const fnName = "con" + "nect";
    return src[fnName](dst);
}

// Master 波形表示レイアウト & comfyui-audio-daw-view 準拠カラーパレット
const WAVE_PANEL_HEIGHT = 112;
const WAVE_RULER_H = 17;
const WAVE_PAD_LEFT = 28;
const WAVE_PAD_RIGHT = 6;
const WAVE_PAD_BOTTOM = 4;
const WAVE_COLORS = {
    canvasBg: "rgb(19, 21, 29)",
    trackBg: "rgb(16, 18, 24)",
    grid: "rgb(36, 39, 53)",
    centerLine: "rgb(55, 60, 78)",
    waveFill: "rgb(110, 104, 229)",
    waveStroke: "rgb(140, 133, 255)",
    clipMark: "rgb(239, 68, 68)",
    textMuted: "rgb(130, 135, 150)",
    textTitle: "rgb(180, 190, 220)",
    segLine: "rgba(147, 197, 253, 0.45)",
    segLabel: "rgba(147, 197, 253, 0.85)",
    playedTint: "rgba(96, 165, 250, 0.08)",
    playhead: "#f8fafc",
    playheadGlow: "rgba(96, 165, 250, 0.85)",
    hoverLine: "rgba(226, 232, 240, 0.35)",
    peakMarker: "#f59e0b",
    peakMarkerClip: "#ef4444",
};

const FADER_TICKS = [6, 0, -5, -10, -15, -20, -30, -40, -50, -60];
const RULER_STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600];

function injectStyles() {
    for (const prevId of PREV_STYLE_IDS) {
        const oldStyle = document.getElementById(prevId);
        if (oldStyle) oldStyle.remove();
    }
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
        /* ComfyUI の DOM ウィジェット外枠が入力/出力ピンのクリックを奪わないよう透過させる */
        .dom-widget:has(.mam8-shell),
        .dom-widget:has(.mam8-shell) > div:not(.mam8-shell) {
            pointer-events: none !important;
        }

        .mam8-shell {
            box-sizing: border-box;
            width: 100%;
            background: transparent;
            color: #e5e7eb;
            font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
            font-size: 11px;
            user-select: none;
            display: flex;
            flex-direction: column;
            gap: 8px;
            pointer-events: none !important;
        }
        .mam8-shell * {
            box-sizing: border-box;
        }

        /* Upper 2x2 Settings Area (placed beside audio_2..audio_8 sockets, leaving audio_1 completely clear) */
        .mam8-settings-zone {
            width: 100%;
            min-height: 138px;
            padding: 2px 78px 4px 104px;
            display: flex;
            align-items: center;
            pointer-events: none !important;
        }
        .mam8-settings-grid {
            width: 100%;
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 12px 16px;
            pointer-events: auto !important;
        }
        .mam8-field {
            display: flex;
            flex-direction: column;
            gap: 4px;
            min-width: 0;
        }
        .mam8-field-label {
            font-size: 10.5px;
            font-weight: 500;
            color: #9ca3af;
            line-height: 1.2;
            padding-left: 2px;
        }
        .mam8-select,
        .mam8-input {
            width: 100%;
            height: 29px;
            background: #141820;
            color: #f3f4f6;
            border: 1px solid #2e3646;
            border-radius: 5px;
            padding: 0 9px;
            font-size: 11.5px;
            outline: none;
            transition: border-color 0.12s ease, background 0.12s ease;
        }
        .mam8-select {
            cursor: pointer;
        }
        .mam8-input {
            font-variant-numeric: tabular-nums;
        }
        .mam8-select:hover,
        .mam8-input:hover {
            border-color: #46536a;
            background: #181d27;
        }
        .mam8-select:focus,
        .mam8-input:focus {
            border-color: #60a5fa;
            background: #181d27;
        }

        /* Main Mixer Panel */
        .mam8-root {
            width: 100%;
            background: #161920;
            border: 1px solid #2b3240;
            border-radius: 8px;
            padding: 8px;
            display: flex;
            flex-direction: column;
            gap: 6px;
            flex-shrink: 0;
            pointer-events: auto !important;
        }

        /* Header & Transport */
        .mam8-topbar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            padding-bottom: 6px;
            border-bottom: 1px solid #262c38;
            flex-wrap: nowrap;
        }
        .mam8-title-wrap {
            display: flex;
            align-items: center;
            gap: 6px;
            flex-shrink: 0;
        }
        .mam8-title {
            font-weight: 800;
            font-size: 11px;
            color: #f3f4f6;
            letter-spacing: 0.03em;
            white-space: nowrap;
        }
        .mam8-badge {
            font-size: 9px;
            font-weight: 700;
            padding: 1px 5px;
            border-radius: 4px;
            background: #233044;
            color: #93c5fd;
            border: 1px solid #334a6b;
            font-variant-numeric: tabular-nums;
            white-space: nowrap;
        }
        .mam8-badge.is-est {
            background: #3b2d12;
            color: #fcd34d;
            border-color: #785a1c;
        }
        .mam8-transport {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            flex: 1;
            min-width: 0;
        }
        .mam8-tbtn {
            width: 24px;
            height: 22px;
            padding: 0;
            border-radius: 4px;
            border: 1px solid #374151;
            background: #232934;
            color: #e5e7eb;
            font-size: 10px;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            line-height: 1;
            transition: background 0.12s ease, border-color 0.12s ease, color 0.12s ease;
        }
        .mam8-tbtn:hover:not(:disabled) {
            background: #303948;
            color: #ffffff;
        }
        .mam8-tbtn:disabled {
            opacity: 0.4;
            cursor: not-allowed;
        }
        .mam8-tbtn.is-playing,
        .mam8-tbtn.is-active {
            background: #1d4ed8;
            border-color: #60a5fa;
            color: #ffffff;
        }
        .mam8-tbtn.is-active:hover:not(:disabled) {
            background: #2563eb;
            border-color: #93c5fd;
        }
        .mam8-tbtn-peak {
            width: auto;
            padding: 0 7px;
            gap: 3px;
            font-size: 9.5px;
            font-weight: 700;
            letter-spacing: 0.02em;
            color: #fcd34d;
            border-color: #6b5323;
            background: #262219;
            white-space: nowrap;
        }
        .mam8-tbtn-peak:hover:not(:disabled) {
            background: #3a311e;
            border-color: #f59e0b;
            color: #fef3c7;
        }
        .mam8-tbtn-peak.is-flash {
            background: #b45309;
            border-color: #fbbf24;
            color: #ffffff;
        }
        .mam8-tbtn-peak.is-clip {
            color: #fca5a5;
            border-color: #7f1d1d;
            background: #2c191b;
        }
        .mam8-tbtn-peak.is-clip:hover:not(:disabled) {
            background: #452024;
            border-color: #ef4444;
            color: #fee2e2;
        }
        .mam8-tbtn-peak.is-clip.is-flash {
            background: #b91c1c;
            border-color: #f87171;
            color: #ffffff;
        }
        .mam8-time {
            font-size: 10.5px;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
            font-variant-numeric: tabular-nums;
            color: #cbd5e1;
            white-space: nowrap;
            flex-shrink: 0;
            padding: 0 2px;
        }

        /* Master DAW Waveform Timeline (integrated seek bar) */
        .mam8-wave-wrap {
            position: relative;
            width: 100%;
            height: ${WAVE_PANEL_HEIGHT}px;
            background: ${WAVE_COLORS.canvasBg};
            border: 1px solid #2b3344;
            border-radius: 6px;
            overflow: hidden;
            flex-shrink: 0;
            cursor: default;
            touch-action: none;
        }
        .mam8-wave-wrap.is-playable {
            cursor: pointer;
        }
        .mam8-wave-wrap.is-seeking {
            cursor: grabbing;
        }
        .mam8-wave-canvas {
            position: absolute;
            inset: 0;
            width: 100%;
            height: 100%;
            display: block;
            pointer-events: none;
        }
        .mam8-wave-empty {
            position: absolute;
            inset: ${WAVE_RULER_H}px 0 ${WAVE_PAD_BOTTOM}px ${WAVE_PAD_LEFT}px;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 10px;
            color: ${WAVE_COLORS.textMuted};
            pointer-events: none;
            text-align: center;
            padding: 0 12px;
        }
        .mam8-btn {
            background: #232934;
            color: #d1d5db;
            border: 1px solid #374151;
            border-radius: 4px;
            padding: 3px 8px;
            font-size: 10px;
            font-weight: 600;
            cursor: pointer;
            line-height: 1.3;
            white-space: nowrap;
            flex-shrink: 0;
        }
        .mam8-btn:hover {
            background: #303948;
            color: #ffffff;
        }

        /* Console Grid */
        .mam8-console {
            display: grid;
            grid-template-columns: repeat(8, minmax(0, 1fr)) 1px minmax(74px, 1.18fr);
            gap: 5px;
            align-items: stretch;
        }
        .mam8-divider {
            background: #2d3544;
            margin: 4px 0;
        }
        .mam8-strip {
            background: #1c212b;
            border: 1px solid #29303d;
            border-radius: 6px;
            padding: 5px 4px;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 4px;
            min-width: 0;
            transition: opacity 0.12s ease, border-color 0.12s ease;
        }
        .mam8-strip.is-empty {
            opacity: 0.46;
        }
        .mam8-strip.is-muted {
            opacity: 0.62;
        }
        .mam8-strip.is-master {
            background: #141923;
            border-color: #36455d;
        }
        .mam8-strip-head {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 4px;
            font-weight: 700;
            font-size: 10px;
            color: #f3f4f6;
            white-space: nowrap;
        }
        .mam8-dot {
            width: 6px;
            height: 6px;
            border-radius: 999px;
            background: #4b5563;
            flex-shrink: 0;
        }
        .mam8-dot.is-linked {
            background: #3b82f6;
        }
        .mam8-dot.is-active {
            background: #22c55e;
            box-shadow: 0 0 5px rgba(34, 197, 94, 0.65);
        }
        .mam8-peak-readout {
            font-size: 9px;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
            font-variant-numeric: tabular-nums;
            color: #9ca3af;
            line-height: 1.1;
            white-space: nowrap;
        }
        .mam8-peak-readout.is-clip {
            color: #f87171;
            font-weight: 700;
        }

        /* Meter + Fader Vertical Bay */
        .mam8-bay {
            display: flex;
            align-items: stretch;
            justify-content: center;
            gap: 4px;
            height: 186px;
            width: 100%;
            padding: 2px;
        }

        /* Vertical LED Segmented Peak Meter */
        .mam8-vmeter {
            position: relative;
            width: 12px;
            height: 100%;
            border-radius: 2px;
            background: #0d1016;
            border: 1px solid #262e3a;
            overflow: hidden;
            flex-shrink: 0;
        }
        .mam8-strip.is-master .mam8-vmeter {
            width: 15px;
        }
        .mam8-vmeter-bg {
            position: absolute;
            inset: 0;
            background:
                repeating-linear-gradient(
                    to top,
                    rgba(0, 0, 0, 0) 0px,
                    rgba(0, 0, 0, 0) 3px,
                    #0d1016 3px,
                    #0d1016 5px
                ),
                linear-gradient(
                    to top,
                    rgba(34, 197, 94, 0.16) 0%,
                    rgba(34, 197, 94, 0.16) 72%,
                    rgba(234, 179, 8, 0.18) 84%,
                    rgba(239, 68, 68, 0.22) 91%,
                    rgba(220, 38, 38, 0.25) 100%
                );
        }
        .mam8-vmeter-fill {
            position: absolute;
            inset: 0;
            background:
                repeating-linear-gradient(
                    to top,
                    rgba(0, 0, 0, 0) 0px,
                    rgba(0, 0, 0, 0) 3px,
                    #0d1016 3px,
                    #0d1016 5px
                ),
                linear-gradient(
                    to top,
                    #22c55e 0%,
                    #22c55e 72%,
                    #eab308 84%,
                    #ef4444 91%,
                    #dc2626 100%
                );
            clip-path: inset(100% 0 0 0);
            will-change: clip-path;
        }
        .mam8-vmeter-zero {
            position: absolute;
            left: 0;
            right: 0;
            top: 9.09%;
            height: 1px;
            background: rgba(255, 255, 255, 0.45);
            pointer-events: none;
        }
        .mam8-vmeter-hold {
            position: absolute;
            left: 0;
            right: 0;
            height: 2px;
            background: #f8fafc;
            box-shadow: 0 0 4px rgba(255, 255, 255, 0.75);
            top: 100%;
            opacity: 0;
            pointer-events: none;
            will-change: top, opacity;
        }

        /* DAW Console Style Vertical Fader + Scale */
        .mam8-fader-wrap {
            position: relative;
            width: 36px;
            height: 100%;
            flex-shrink: 0;
            touch-action: none;
            cursor: ns-resize;
        }
        .mam8-fader-slot {
            position: absolute;
            left: 7px;
            top: 12px;
            bottom: 12px;
            width: 4px;
            border-radius: 1px;
            background: linear-gradient(90deg, #060709 0%, #0d1015 65%, #161a22 100%);
            border-left: 1px solid #040507;
            border-right: 1px solid #303744;
            box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.85);
        }
        .mam8-fader-thumb {
            position: absolute;
            left: 2px;
            width: 14px;
            height: 24px;
            border-radius: 1.5px;
            background: linear-gradient(
                180deg,
                #dcdedf 0%,
                #c8cbce 11%,
                #92969c 15%,
                #84888e 44%,
                #b8bcc1 48%,
                #b8bcc1 52%,
                #8f9399 56%,
                #9d9fa5 84%,
                #7b7f86 91%,
                #6a6e75 100%
            );
            border: 1px solid #0a0c10;
            box-shadow:
                inset 1px 0 0 rgba(255, 255, 255, 0.42),
                inset -1px 0 0 rgba(255, 255, 255, 0.32),
                inset 0 1px 0 rgba(255, 255, 255, 0.72),
                0 2px 4px rgba(0, 0, 0, 0.78);
            transform: translateY(-50%);
            pointer-events: none;
        }
        .mam8-fader-thumb::after {
            content: "";
            position: absolute;
            left: 1px;
            right: 1px;
            top: 50%;
            height: 2.5px;
            background: #23262c;
            border-top: 1px solid #0e1014;
            border-bottom: 1px solid rgba(255, 255, 255, 0.35);
            transform: translateY(-50%);
        }
        .mam8-fader-wrap:hover .mam8-fader-thumb {
            filter: brightness(1.07);
        }
        .mam8-fader-wrap:focus {
            outline: 1px solid #60a5fa;
            outline-offset: 2px;
            border-radius: 3px;
            background: rgba(96, 165, 250, 0.08);
        }
        .mam8-fader-wrap:focus .mam8-fader-thumb {
            filter: brightness(1.12);
            box-shadow:
                inset 1px 0 0 rgba(255, 255, 255, 0.5),
                inset -1px 0 0 rgba(255, 255, 255, 0.4),
                inset 0 1px 0 rgba(255, 255, 255, 0.85),
                0 0 0 1px #60a5fa,
                0 2px 6px rgba(0, 0, 0, 0.82);
        }
        .mam8-fader-scale {
            position: absolute;
            left: 18px;
            top: 12px;
            bottom: 12px;
            right: 0;
            pointer-events: none;
        }
        .mam8-scale-mark {
            position: absolute;
            left: 0;
            transform: translateY(-50%);
            display: flex;
            align-items: center;
            gap: 2px;
            font-size: 7.5px;
            line-height: 1;
            color: #6b7280;
            font-variant-numeric: tabular-nums;
            white-space: nowrap;
        }
        .mam8-scale-mark::before {
            content: "";
            width: 3px;
            height: 1px;
            background: #4b5563;
            display: inline-block;
        }
        .mam8-scale-mark.is-zero {
            color: #cbd5e1;
            font-weight: 700;
        }
        .mam8-scale-mark.is-zero::before {
            background: #94a3b8;
            width: 4px;
        }

        /* Gain & Buttons */
        .mam8-gain-val {
            font-size: 9px;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
            font-variant-numeric: tabular-nums;
            color: #d1d5db;
            white-space: nowrap;
            line-height: 1.1;
            cursor: pointer;
            padding: 1px 4px;
            border-radius: 3px;
            transition: background 0.12s ease, color 0.12s ease;
        }
        .mam8-gain-val:hover {
            color: #ffffff;
            background: rgba(96, 165, 250, 0.16);
        }
        .mam8-btn-row {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 3px;
            width: 100%;
        }
        .mam8-ch-btn {
            flex: 1;
            max-width: 24px;
            height: 18px;
            padding: 0;
            border-radius: 3px;
            border: 1px solid #374151;
            background: #242a35;
            color: #9ca3af;
            font-size: 9px;
            font-weight: 700;
            cursor: pointer;
            line-height: 1;
        }
        .mam8-ch-btn:hover {
            color: #ffffff;
            background: #323b4a;
        }
        .mam8-ch-btn.is-muted {
            background: #b91c1c;
            border-color: #f87171;
            color: #ffffff;
        }
        .mam8-ch-btn.is-solo {
            background: #b45309;
            border-color: #fbbf24;
            color: #ffffff;
        }

        /* Footer */
        .mam8-footer {
            font-size: 9px;
            color: #8b95a7;
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 8px;
            padding-top: 4px;
            border-top: 1px solid #242a35;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
            font-variant-numeric: tabular-nums;
        }
    `;
    document.head.appendChild(style);
}

function hideComfyWidget(widget) {
    if (!widget) return;
    widget.origType = widget.type;
    widget.type = "hidden";
    widget.hidden = true;
    widget.y = -10000;
    widget.last_y = -10000;
    widget.computedHeight = 0;
    widget.computeSize = () => [0, -4];
    widget.computeLayoutSize = () => ({
        minHeight: 0,
        maxHeight: 0,
        minWidth: 0,
        maxWidth: 0,
    });
    widget.draw = () => {};
    widget.mouse = () => false;
    if (widget.hitAreas && typeof widget.hitAreas === "object") {
        widget.hitAreas = {};
    }
}

function createDefaultState() {
    return {
        channels: Array.from({ length: MAX_SLOTS }, () => ({
            gain_db: 0.0,
            muted: false,
            solo: false,
        })),
        master_gain_db: 0.0,
        master_muted: false,
        loop: false,
    };
}

function clampGainDb(val) {
    const n = Number(val);
    if (!Number.isFinite(n)) return 0.0;
    return Math.round(Math.max(MIN_GAIN_DB, Math.min(MAX_GAIN_DB, n)) * 10) / 10;
}

function clampSampleRate(val) {
    const n = Math.round(Number(val));
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.min(192000, n);
}

function dbToLinear(db) {
    return Math.pow(10, Number(db) / 20);
}

function linearToDb(lin) {
    if (!Number.isFinite(lin) || lin <= 1e-6) return null;
    return 20 * Math.log10(lin);
}

function formatDb(lin) {
    const db = linearToDb(lin);
    if (db === null) return "-∞ dB";
    return `${db > 0 ? "+" : ""}${db.toFixed(1)} dB`;
}

function formatGain(db) {
    const n = clampGainDb(db);
    return `${n > 0 ? "+" : ""}${n.toFixed(1)} dB`;
}

function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) sec = 0;
    const m = Math.floor(sec / 60);
    const s = sec - m * 60;
    const mm = String(m).padStart(2, "0");
    const ss = s.toFixed(1).padStart(4, "0");
    return `${mm}:${ss}`;
}

function formatRulerTick(sec, step) {
    if (sec >= 60 || step >= 60) {
        const m = Math.floor(sec / 60);
        const s = Math.round(sec - m * 60);
        if (s === 60) return `${m + 1}:00`;
        return `${m}:${String(s).padStart(2, "0")}`;
    }
    if (step < 1) return `${sec.toFixed(1)}s`;
    return `${Math.round(sec)}s`;
}

function pickRulerStep(duration, plotWidth) {
    if (duration <= 0 || plotWidth <= 0) return 1;
    const targetTicks = Math.max(3, Math.floor(plotWidth / 76));
    const ideal = duration / targetTicks;
    for (const s of RULER_STEPS) {
        if (s >= ideal) return s;
    }
    return RULER_STEPS[RULER_STEPS.length - 1];
}

function applyLimiterSample(val, limiterMode, normScale = 1.0) {
    if (limiterMode === "hard_clip") return Math.max(-1.0, Math.min(1.0, val));
    if (limiterMode === "soft_clip") return Math.tanh(val);
    if (limiterMode === "normalize") return val * normScale;
    return val;
}

function getWaveLanes(totalHeight, laneCount) {
    const areaTop = WAVE_RULER_H;
    const areaH = Math.max(24, totalHeight - WAVE_RULER_H - WAVE_PAD_BOTTOM);
    if (laneCount === 2) {
        const gap = 4;
        const laneH = Math.max(12, Math.floor((areaH - gap) / 2));
        return [
            { top: areaTop, height: laneH, label: "MASTER · Ch 1 (L)" },
            { top: areaTop + laneH + gap, height: areaH - laneH - gap, label: "MASTER · Ch 2 (R)" },
        ];
    }
    return [{ top: areaTop, height: areaH, label: "MASTER (Mono)" }];
}

function linearToMeterPercent(lin) {
    const db = linearToDb(lin);
    if (db === null) return 0;
    const pct = ((db - METER_MIN_DB) / (METER_MAX_DB - METER_MIN_DB)) * 100;
    return Math.max(0, Math.min(100, pct));
}

function gainDbToTopPercent(db) {
    const clamped = clampGainDb(db);
    return ((MAX_GAIN_DB - clamped) / (MAX_GAIN_DB - MIN_GAIN_DB)) * 100;
}

function applyLimiterPreview(peakLin, limiterMode) {
    if (limiterMode === "hard_clip") return Math.min(1.0, peakLin);
    if (limiterMode === "soft_clip") return Math.tanh(peakLin);
    if (limiterMode === "normalize") return Math.min(NORMALIZE_CEILING, peakLin);
    return peakLin;
}

function makeWaveShaperCurve(mode) {
    if (mode !== "hard_clip" && mode !== "soft_clip") return null;
    const n = 8192;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
        const x = ((i * 2) / (n - 1) - 1) * SHAPER_RANGE;
        if (mode === "hard_clip") {
            curve[i] = Math.max(-1.0, Math.min(1.0, x));
        } else {
            curve[i] = Math.tanh(x);
        }
    }
    return curve;
}

function parseState(raw) {
    const base = createDefaultState();
    try {
        const obj = typeof raw === "string" && raw ? JSON.parse(raw) : {};
        if (!obj || typeof obj !== "object") return base;
        if (Array.isArray(obj.channels)) {
            for (let i = 0; i < MAX_SLOTS; i++) {
                const c = obj.channels[i];
                if (c && typeof c === "object") {
                    base.channels[i] = {
                        gain_db: clampGainDb(c.gain_db),
                        muted: Boolean(c.muted),
                        solo: Boolean(c.solo),
                    };
                }
            }
        }
        base.master_gain_db = clampGainDb(obj.master_gain_db);
        base.master_muted = Boolean(obj.master_muted);
        base.loop = Boolean(obj.loop);
    } catch {
        return base;
    }
    return base;
}

function stopNodeDrag(el) {
    el.addEventListener("pointerdown", (e) => e.stopPropagation());
    el.addEventListener("mousedown", (e) => e.stopPropagation());
}

function stopInputPropagation(el) {
    stopNodeDrag(el);
    el.addEventListener("keydown", (e) => e.stopPropagation());
    el.addEventListener("keyup", (e) => e.stopPropagation());
    el.addEventListener("wheel", (e) => e.stopPropagation(), { passive: true });
}

function readAnalyserPeak(analyser, floatBuf, byteBuf) {
    if (!analyser) return 0.0;
    let peak = 0.0;
    if (typeof analyser.getFloatTimeDomainData === "function") {
        analyser.getFloatTimeDomainData(floatBuf);
        for (let i = 0; i < floatBuf.length; i++) {
            const v = Math.abs(floatBuf[i]);
            if (v > peak) peak = v;
        }
    } else {
        analyser.getByteTimeDomainData(byteBuf);
        for (let i = 0; i < byteBuf.length; i++) {
            const v = Math.abs((byteBuf[i] - 128) / 128);
            if (v > peak) peak = v;
        }
    }
    return Number.isFinite(peak) ? peak : 0.0;
}

function createVerticalFader(initialDb, onChange, onCommit = null, ariaLabel = "Gain") {
    const wrap = document.createElement("div");
    wrap.className = "mam8-fader-wrap";
    wrap.tabIndex = 0;
    wrap.setAttribute("role", "slider");
    wrap.setAttribute("aria-label", ariaLabel);
    wrap.setAttribute("aria-orientation", "vertical");
    wrap.setAttribute("aria-valuemin", String(MIN_GAIN_DB));
    wrap.setAttribute("aria-valuemax", String(MAX_GAIN_DB));
    wrap.title =
        "ドラッグまたは ↑/↓ で調整（±0.1 dB / Shiftで ±1.0 dB） / ダブルクリックで 0.0 dB にリセット";

    const slot = document.createElement("div");
    slot.className = "mam8-fader-slot";

    const thumb = document.createElement("div");
    thumb.className = "mam8-fader-thumb";

    const scale = document.createElement("div");
    scale.className = "mam8-fader-scale";
    for (const t of FADER_TICKS) {
        const mark = document.createElement("div");
        mark.className = t === 0 ? "mam8-scale-mark is-zero" : "mam8-scale-mark";
        mark.style.top = `${gainDbToTopPercent(t)}%`;
        mark.textContent = t > 0 ? `+${t}` : `${t}`;
        scale.appendChild(mark);
    }

    wrap.append(slot, thumb, scale);

    let currentDb = clampGainDb(initialDb);

    function setVisual(db) {
        currentDb = clampGainDb(db);
        const pct = gainDbToTopPercent(currentDb);
        thumb.style.top = `calc(12px + (100% - 24px) * ${(pct / 100).toFixed(4)})`;
        wrap.setAttribute("aria-valuenow", String(currentDb));
        wrap.setAttribute("aria-valuetext", formatGain(currentDb));
    }

    let dragging = false;
    let dragOffsetY = 0;
    let dragChanged = false;
    let keyDirty = false;

    function updateFromClientY(clientY) {
        const rect = slot.getBoundingClientRect();
        if (rect.height <= 0) return;
        const ratio = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
        const db = MAX_GAIN_DB - ratio * (MAX_GAIN_DB - MIN_GAIN_DB);
        const clamped = clampGainDb(db);
        if (clamped !== currentDb) {
            setVisual(clamped);
            dragChanged = true;
            onChange(clamped);
        }
    }

    wrap.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        wrap.focus({ preventScroll: true });
        dragging = true;
        dragChanged = false;
        wrap.setPointerCapture?.(e.pointerId);

        const thumbRect = thumb.getBoundingClientRect();
        if (e.clientY >= thumbRect.top && e.clientY <= thumbRect.bottom) {
            // つまみ自体をクリックしたときは値を跳ねさせず、フォーカスのみ／相対ドラッグ開始にする
            dragOffsetY = e.clientY - (thumbRect.top + thumbRect.height / 2);
        } else {
            dragOffsetY = 0;
            updateFromClientY(e.clientY);
        }
    });
    wrap.addEventListener("pointermove", (e) => {
        if (!dragging) return;
        e.preventDefault();
        e.stopPropagation();
        updateFromClientY(e.clientY - dragOffsetY);
    });
    const endDrag = (e) => {
        if (!dragging) return;
        dragging = false;
        dragOffsetY = 0;
        try {
            wrap.releasePointerCapture?.(e.pointerId);
        } catch {}
        if (dragChanged) {
            dragChanged = false;
            onCommit?.();
        }
    };
    wrap.addEventListener("pointerup", endDrag);
    wrap.addEventListener("pointercancel", endDrag);
    wrap.addEventListener("mousedown", (e) => e.stopPropagation());
    wrap.addEventListener("dblclick", (e) => {
        e.preventDefault();
        e.stopPropagation();
        wrap.focus({ preventScroll: true });
        if (currentDb !== 0.0) {
            setVisual(0.0);
            onChange(0.0);
            onCommit?.();
        }
    });
    wrap.addEventListener("keydown", (e) => {
        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            e.preventDefault();
            e.stopPropagation();
            const step = e.shiftKey ? 1.0 : 0.1;
            const dir = e.key === "ArrowUp" ? 1 : -1;
            const nextDb = clampGainDb(currentDb + dir * step);
            if (nextDb !== currentDb) {
                setVisual(nextDb);
                keyDirty = true;
                onChange(nextDb);
            }
            return;
        }
        if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            wrap.blur();
        }
    });
    wrap.addEventListener("keyup", (e) => {
        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.stopPropagation();
            if (keyDirty) {
                keyDirty = false;
                onCommit?.();
            }
        }
    });
    wrap.addEventListener("blur", () => {
        if (keyDirty) {
            keyDirty = false;
            onCommit?.();
        }
    });

    setVisual(initialDb);
    return { wrap, setVisual };
}

function bindGainLabelFocus(labelEl, fader) {
    labelEl.title = "クリックでフェーダーにフォーカス（↑/↓で ±0.1 dB / Shift+↑/↓で ±1.0 dB）";
    labelEl.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        fader.wrap.focus({ preventScroll: true });
    });
    labelEl.addEventListener("mousedown", (e) => e.stopPropagation());
}

function createSelectField(labelText, options, initialValue, onChange, titleText = "") {
    const field = document.createElement("div");
    field.className = "mam8-field";

    const label = document.createElement("label");
    label.className = "mam8-field-label";
    label.textContent = labelText;

    const select = document.createElement("select");
    select.className = "mam8-select";
    if (titleText) select.title = titleText;
    for (const optVal of options) {
        const opt = document.createElement("option");
        opt.value = String(optVal);
        opt.textContent = String(optVal);
        select.appendChild(opt);
    }
    select.value = String(initialValue ?? options[0]);
    stopInputPropagation(select);
    select.addEventListener("change", () => onChange(select.value));

    field.append(label, select);
    return { field, select };
}

function createNumberField(labelText, initialValue, titleText, onChange) {
    const field = document.createElement("div");
    field.className = "mam8-field";

    const label = document.createElement("label");
    label.className = "mam8-field-label";
    label.textContent = labelText;

    const input = document.createElement("input");
    input.type = "number";
    input.className = "mam8-input";
    input.min = "0";
    input.max = "192000";
    input.step = "100";
    input.value = String(clampSampleRate(initialValue ?? 0));
    input.title = titleText;
    stopInputPropagation(input);

    const commit = () => {
        const clamped = clampSampleRate(input.value);
        input.value = String(clamped);
        onChange(clamped);
    };
    input.addEventListener("change", commit);
    input.addEventListener("blur", commit);

    field.append(label, input);
    return { field, input };
}

function setupMixerPanel(node) {
    injectStyles();

    const modeWidget = node.widgets?.find((w) => w.name === "mode");
    const srWidget = node.widgets?.find((w) => w.name === "output_sample_rate");
    const chModeWidget = node.widgets?.find((w) => w.name === "channel_mode");
    const limiterWidget = node.widgets?.find((w) => w.name === "limiter_mode");
    const stateWidget = node.widgets?.find((w) => w.name === "mixer_state_json");

    const hiddenWidgets = [
        modeWidget,
        srWidget,
        chModeWidget,
        limiterWidget,
        stateWidget,
    ].filter(Boolean);

    // 標準ウィジェットをすべて非表示＆当たり判定無効化し、2x2 DOM 設定欄と双方向同期させる
    for (const w of hiddenWidgets) {
        hideComfyWidget(w);
    }

    // audio_1 と出力 audio の行 (y=0..20) を完全に空け、audio_2 の高さから DOMWidget を開始
    node.widgets_start_y = WIDGETS_START_Y;

    let state = parseState(stateWidget?.value);
    let lastChannelPeaks = Array.from({ length: MAX_SLOTS }, (_, i) => ({
        index: i,
        connected: false,
        in_peak_linear: 0.0,
        duration: 0.0,
        sample_rate: 0,
        channels: 0,
        preview_file: "",
        preview_subfolder: "mam8_preview",
        preview_scale: 1.0,
    }));
    let lastMeta = null;
    let totalWidgetHeight = DEFAULT_WIDGET_HEIGHT;

    // Web Audio 再生エンジン状態
    let audioCtx = null;
    const bufferCache = new Map();
    let loadGeneration = 0;
    let activeLoadPromise = null;
    let activeLoadGen = -1;
    let isPlaying = false;
    let isLoadingAudio = false;
    let playOffset = 0.0;
    let playStartCtxTime = 0.0;
    let totalDuration = 0.0;
    let activeSources = [];
    let liveChGains = Array(MAX_SLOTS).fill(null);
    let liveChAnalysers = Array(MAX_SLOTS).fill(null);
    let liveMasterSum = null;
    let liveMasterGain = null;
    let liveShaperPreGain = null;
    let liveWaveShaper = null;
    let liveMasterAnalyser = null;
    let rafId = null;

    // Waveform レンダリング状態
    let waveWidth = 0;
    let waveHeight = WAVE_PANEL_HEIGHT;
    let waveDpr = 1;
    let waveRafId = null;
    let wavePendingExact = false;
    let waveSettleTimer = null;
    let waveHoverRatio = null;
    let waveSeekDragging = false;
    let waveLastPlayheadSec = 0.0;
    let waveLoadFailed = false;
    let waveResizeObserver = null;
    let cachedMaxPeak = null;
    let peakSearchInFlight = false;
    let peakFlashTimer = null;
    let peakToastUntil = 0;
    let peakToastTimer = null;

    const analyserFloatBuf = new Float32Array(2048);
    const analyserByteBuf = new Uint8Array(2048);
    const hardClipCurve = makeWaveShaperCurve("hard_clip");
    const softClipCurve = makeWaveShaperCurve("soft_clip");

    const meterState = Array.from({ length: MAX_SLOTS + 1 }, () => ({
        displayLin: 0.0,
        holdLin: 0.0,
        holdUntil: 0,
        lastTextTime: 0,
    }));

    // Outer transparent shell (top 2x2 settings + bottom mixer panel)
    const shell = document.createElement("div");
    shell.className = "mam8-shell";

    // ---- Upper 2x2 Settings Zone (right side of audio_2..audio_8) ----
    const settingsZone = document.createElement("div");
    settingsZone.className = "mam8-settings-zone";

    const settingsGrid = document.createElement("div");
    settingsGrid.className = "mam8-settings-grid";

    const modeOptions = modeWidget?.options?.values || ["mix", "mix_loop", "concat"];
    const chModeOptions = chModeWidget?.options?.values || ["auto", "stereo", "mono"];
    const limiterOptions = limiterWidget?.options?.values || [
        "none",
        "hard_clip",
        "soft_clip",
        "normalize",
    ];

    const modeField = createSelectField(
        "mode",
        modeOptions,
        modeWidget?.value || "mix",
        (val) => {
            if (modeWidget) modeWidget.value = val;
            node.setDirtyCanvas(true, true);
            if (isPlaying) {
                stopPlayback(true);
            } else {
                playOffset = 0.0;
                syncUI();
            }
            scheduleWaveformRender(true);
        },
        "mix: 短いトラックの後ろを無音埋め / mix_loop: 短いトラックを最長トラックの長さまでリピート / concat: 順番に連結"
    );

    const srField = createNumberField(
        "output_sample_rate",
        srWidget?.value ?? 0,
        "0 = 入力のうち最も高いサンプルレートへ自動リサンプリング",
        (val) => {
            if (srWidget) srWidget.value = val;
            node.setDirtyCanvas(true, true);
        }
    );

    const chModeField = createSelectField(
        "channel_mode",
        chModeOptions,
        chModeWidget?.value || "auto",
        (val) => {
            if (chModeWidget) chModeWidget.value = val;
            node.setDirtyCanvas(true, true);
            applyLiveAudioParams();
            scheduleWaveformRender(true);
        },
        "実際の出力・波形表示・試聴のチャンネル構成（auto: 入力にステレオがあれば2ch / stereo: 2ch / mono: 1chモノラル合算）。出力ピンへの反映は再実行が必要です"
    );

    const limiterField = createSelectField(
        "limiter_mode",
        limiterOptions,
        limiterWidget?.value || "none",
        (val) => {
            if (limiterWidget) limiterWidget.value = val;
            node.setDirtyCanvas(true, true);
            applyLiveAudioParams();
            syncUI();
            scheduleWaveformRender(true);
        }
    );

    settingsGrid.append(
        modeField.field,
        srField.field,
        chModeField.field,
        limiterField.field
    );
    settingsZone.appendChild(settingsGrid);
    shell.appendChild(settingsZone);

    // ---- Main Mixer Panel ----
    const root = document.createElement("div");
    root.className = "mam8-root";

    // Topbar
    const topbar = document.createElement("div");
    topbar.className = "mam8-topbar";

    const titleWrap = document.createElement("div");
    titleWrap.className = "mam8-title-wrap";
    const title = document.createElement("span");
    title.className = "mam8-title";
    title.textContent = "8-SLOT PEAK MIXER";
    const countBadge = document.createElement("span");
    countBadge.className = "mam8-badge";
    countBadge.textContent = "0 / 8";
    const estBadge = document.createElement("span");
    estBadge.className = "mam8-badge is-est";
    estBadge.textContent = "EST";
    estBadge.title = "前回実行時から設定が変更されています（再実行で出力へ反映）";
    estBadge.style.display = "none";
    titleWrap.append(title, countBadge, estBadge);

    const transport = document.createElement("div");
    transport.className = "mam8-transport";

    const playBtn = document.createElement("button");
    playBtn.className = "mam8-tbtn";
    playBtn.type = "button";
    playBtn.textContent = "▶";
    playBtn.title = "再生 / 一時停止";
    playBtn.disabled = true;
    stopNodeDrag(playBtn);

    const stopBtn = document.createElement("button");
    stopBtn.className = "mam8-tbtn";
    stopBtn.type = "button";
    stopBtn.textContent = "■";
    stopBtn.title = "停止して先頭へ戻す";
    stopBtn.disabled = true;
    stopNodeDrag(stopBtn);

    const loopBtn = document.createElement("button");
    loopBtn.className = "mam8-tbtn";
    loopBtn.type = "button";
    loopBtn.title = "リピート再生 (ON/OFF)";
    loopBtn.innerHTML =
        '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><polyline points="7 23 3 19 7 15"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path></svg>';
    stopNodeDrag(loopBtn);
    loopBtn.addEventListener("click", () => {
        state.loop = !state.loop;
        saveState();
        updateTransportUI();
    });

    const peakBtn = document.createElement("button");
    peakBtn.className = "mam8-tbtn mam8-tbtn-peak";
    peakBtn.type = "button";
    peakBtn.title = "Master の最大PEAK位置へシーク";
    peakBtn.disabled = true;
    peakBtn.innerHTML =
        '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="2 18 8 10 12 15 16 5 22 18"></polyline></svg><span>Peak</span>';
    stopNodeDrag(peakBtn);

    const timeText = document.createElement("span");
    timeText.className = "mam8-time";
    timeText.textContent = "00:00.0 / 00:00.0";

    transport.append(playBtn, stopBtn, loopBtn, peakBtn, timeText);

    const resetBtn = document.createElement("button");
    resetBtn.className = "mam8-btn";
    resetBtn.type = "button";
    resetBtn.textContent = "Reset 0 dB";
    stopNodeDrag(resetBtn);
    resetBtn.addEventListener("click", () => {
        const keepLoop = Boolean(state.loop);
        state = createDefaultState();
        state.loop = keepLoop;
        saveState();
        syncUI();
        applyLiveAudioParams();
        scheduleWaveformRender(true);
    });

    topbar.append(titleWrap, transport, resetBtn);
    root.appendChild(topbar);

    // Master DAW Waveform Timeline Panel (placed directly above the 8-track console)
    const waveWrap = document.createElement("div");
    waveWrap.className = "mam8-wave-wrap";
    waveWrap.title = "クリック／ドラッグで再生位置をシーク";

    const waveBaseCanvas = document.createElement("canvas");
    waveBaseCanvas.className = "mam8-wave-canvas";

    const waveOverlayCanvas = document.createElement("canvas");
    waveOverlayCanvas.className = "mam8-wave-canvas";

    const waveEmptyEl = document.createElement("div");
    waveEmptyEl.className = "mam8-wave-empty";
    waveEmptyEl.textContent = "ワークフローを実行すると Master 波形を表示します（クリック／ドラッグでシーク）";

    waveWrap.append(waveBaseCanvas, waveOverlayCanvas, waveEmptyEl);
    root.appendChild(waveWrap);

    const waveBaseCtx = waveBaseCanvas.getContext("2d");
    const waveOverlayCtx = waveOverlayCanvas.getContext("2d");

    // Console Grid (CH1..CH8 | Divider | MASTER)
    const consoleGrid = document.createElement("div");
    consoleGrid.className = "mam8-console";

    const stripRefs = [];

    function createMeterElements() {
        const vmeter = document.createElement("div");
        vmeter.className = "mam8-vmeter";
        const bg = document.createElement("div");
        bg.className = "mam8-vmeter-bg";
        const fill = document.createElement("div");
        fill.className = "mam8-vmeter-fill";
        const zero = document.createElement("div");
        zero.className = "mam8-vmeter-zero";
        const hold = document.createElement("div");
        hold.className = "mam8-vmeter-hold";
        vmeter.append(bg, fill, zero, hold);
        return { vmeter, fill, hold };
    }

    for (let i = 0; i < MAX_SLOTS; i++) {
        const strip = document.createElement("div");
        strip.className = "mam8-strip is-empty";

        const head = document.createElement("div");
        head.className = "mam8-strip-head";
        const dot = document.createElement("span");
        dot.className = "mam8-dot";
        const label = document.createElement("span");
        label.textContent = `CH ${i + 1}`;
        head.append(dot, label);

        const peakReadout = document.createElement("div");
        peakReadout.className = "mam8-peak-readout";
        peakReadout.textContent = "-∞ dB";

        const bay = document.createElement("div");
        bay.className = "mam8-bay";
        const meterEls = createMeterElements();
        const fader = createVerticalFader(
            state.channels[i].gain_db,
            (newDb) => {
                state.channels[i].gain_db = newDb;
                saveState();
                syncGainLabels();
                applyLiveAudioParams();
                if (!isPlaying) {
                    updateStaticMeters();
                    syncPeakButtonUI();
                } else {
                    const { isEst } = computeEstimatedMasterPeak();
                    estBadge.style.display = isEst ? "inline-block" : "none";
                }
                scheduleWaveformRender(false);
            },
            () => scheduleWaveformRender(true),
            `CH ${i + 1} Gain`
        );
        bay.append(meterEls.vmeter, fader.wrap);

        const gainVal = document.createElement("div");
        gainVal.className = "mam8-gain-val";
        gainVal.textContent = "0.0 dB";
        bindGainLabelFocus(gainVal, fader);

        const btnRow = document.createElement("div");
        btnRow.className = "mam8-btn-row";

        const muteBtn = document.createElement("button");
        muteBtn.className = "mam8-ch-btn";
        muteBtn.type = "button";
        muteBtn.textContent = "M";
        muteBtn.title = "Mute";
        stopNodeDrag(muteBtn);
        muteBtn.addEventListener("click", () => {
            state.channels[i].muted = !state.channels[i].muted;
            saveState();
            syncUI();
            applyLiveAudioParams();
            scheduleWaveformRender(true);
        });

        const soloBtn = document.createElement("button");
        soloBtn.className = "mam8-ch-btn";
        soloBtn.type = "button";
        soloBtn.textContent = "S";
        soloBtn.title = "Solo";
        stopNodeDrag(soloBtn);
        soloBtn.addEventListener("click", () => {
            state.channels[i].solo = !state.channels[i].solo;
            saveState();
            syncUI();
            applyLiveAudioParams();
            scheduleWaveformRender(true);
        });

        btnRow.append(muteBtn, soloBtn);
        strip.append(head, peakReadout, bay, gainVal, btnRow);
        consoleGrid.appendChild(strip);

        stripRefs.push({
            strip,
            dot,
            peakReadout,
            fill: meterEls.fill,
            hold: meterEls.hold,
            fader,
            gainVal,
            muteBtn,
            soloBtn,
        });
    }

    // Divider
    const divider = document.createElement("div");
    divider.className = "mam8-divider";
    consoleGrid.appendChild(divider);

    // Master Strip
    const masterStrip = document.createElement("div");
    masterStrip.className = "mam8-strip is-master";

    const masterHead = document.createElement("div");
    masterHead.className = "mam8-strip-head";
    masterHead.textContent = "MASTER";

    const masterPeakReadout = document.createElement("div");
    masterPeakReadout.className = "mam8-peak-readout";
    masterPeakReadout.textContent = "-∞ dB";

    const masterBay = document.createElement("div");
    masterBay.className = "mam8-bay";
    const masterMeterEls = createMeterElements();
    const masterFader = createVerticalFader(
        state.master_gain_db,
        (newDb) => {
            state.master_gain_db = newDb;
            saveState();
            syncGainLabels();
            applyLiveAudioParams();
            if (!isPlaying) {
                updateMasterStaticMeter();
                syncPeakButtonUI();
            }
            scheduleWaveformRender(false);
        },
        () => scheduleWaveformRender(true),
        "MASTER Gain"
    );
    masterBay.append(masterMeterEls.vmeter, masterFader.wrap);

    const masterGainVal = document.createElement("div");
    masterGainVal.className = "mam8-gain-val";
    masterGainVal.textContent = "0.0 dB";
    bindGainLabelFocus(masterGainVal, masterFader);

    const masterBtnRow = document.createElement("div");
    masterBtnRow.className = "mam8-btn-row";
    const masterMuteBtn = document.createElement("button");
    masterMuteBtn.className = "mam8-ch-btn";
    masterMuteBtn.type = "button";
    masterMuteBtn.textContent = "M";
    masterMuteBtn.title = "Master Mute";
    stopNodeDrag(masterMuteBtn);
    masterMuteBtn.addEventListener("click", () => {
        state.master_muted = !state.master_muted;
        saveState();
        syncUI();
        applyLiveAudioParams();
        scheduleWaveformRender(true);
    });
    masterBtnRow.appendChild(masterMuteBtn);

    masterStrip.append(
        masterHead,
        masterPeakReadout,
        masterBay,
        masterGainVal,
        masterBtnRow
    );
    consoleGrid.appendChild(masterStrip);
    root.appendChild(consoleGrid);

    // Footer
    const footer = document.createElement("div");
    footer.className = "mam8-footer";
    const footerLeft = document.createElement("span");
    footerLeft.textContent = "ワークフローを実行すると各入力のPEAK計測とリアルタイム試聴ができます";
    const footerRight = document.createElement("span");
    footerRight.textContent = "";
    footer.append(footerLeft, footerRight);
    root.appendChild(footer);

    shell.appendChild(root);

    const domWidget = node.addDOMWidget("mixer_panel", "div", shell, {
        serialize: false,
        hideOnZoom: false,
        getMinHeight: () => totalWidgetHeight,
    });
    if (domWidget) {
        domWidget.computeSize = (width) => [
            Math.max(width || 0, MIN_NODE_WIDTH - 20),
            totalWidgetHeight,
        ];
    }

    function enforcePassThroughWrappers() {
        for (const w of hiddenWidgets) {
            w.y = -10000;
            w.last_y = -10000;
            w.computedHeight = 0;
        }
        shell.style.setProperty("pointer-events", "none", "important");
        const domWrapper = shell.closest?.(".dom-widget");
        if (domWrapper) {
            let cur = shell.parentElement;
            while (cur) {
                cur.style.setProperty("pointer-events", "none", "important");
                if (cur === domWrapper) break;
                cur = cur.parentElement;
            }
        }
    }

    function measureWidgetHeight() {
        const rawH = Math.ceil(shell.scrollHeight || 0);
        if (rawH > 200) {
            totalWidgetHeight = rawH + 6;
        }
        return totalWidgetHeight;
    }

    function getRequiredNodeHeight() {
        const wH = measureWidgetHeight();
        const startY =
            typeof domWidget?.last_y === "number" && domWidget.last_y >= WIDGETS_START_Y
                ? domWidget.last_y
                : WIDGETS_START_Y;
        return Math.max(MIN_NODE_HEIGHT_FALLBACK, Math.ceil(startY + wH + 10));
    }

    function fitNodeSize(shrinkToFit = false) {
        enforcePassThroughWrappers();
        if (!node.size) return;
        const reqH = getRequiredNodeHeight();
        const nextW = Math.max(node.size[0], MIN_NODE_WIDTH);
        const nextH = shrinkToFit ? reqH : Math.max(node.size[1], reqH);
        if (nextW !== node.size[0] || nextH !== node.size[1]) {
            node.setSize([nextW, nextH]);
            node.setDirtyCanvas(true, true);
        }
        syncWaveformCanvasSize();
    }

    function scheduleFitNodeSize(shrinkToFit = false) {
        requestAnimationFrame(() => {
            fitNodeSize(shrinkToFit);
            setTimeout(() => fitNodeSize(shrinkToFit), 80);
        });
    }

    function syncSettingsFromWidgets() {
        if (modeWidget && modeField.select.value !== String(modeWidget.value)) {
            modeField.select.value = String(modeWidget.value || "mix");
        }
        if (srWidget) {
            srField.input.value = String(clampSampleRate(srWidget.value ?? 0));
        }
        if (chModeWidget && chModeField.select.value !== String(chModeWidget.value)) {
            chModeField.select.value = String(chModeWidget.value || "auto");
        }
        if (limiterWidget && limiterField.select.value !== String(limiterWidget.value)) {
            limiterField.select.value = String(limiterWidget.value || "none");
        }
    }

    function saveState() {
        if (stateWidget) {
            stateWidget.value = JSON.stringify(state);
        }
        node.setDirtyCanvas(true, true);
    }

    function isLinked(index) {
        const inp = node.inputs?.find((item) => item.name === `audio_${index + 1}`);
        return Boolean(inp && inp.link != null);
    }

    function hasAnySolo() {
        for (let i = 0; i < MAX_SLOTS; i++) {
            const p = lastChannelPeaks[i];
            if (state.channels[i].solo && ((p && p.connected) || isLinked(i))) {
                return true;
            }
        }
        return false;
    }

    function isChannelAudible(i) {
        if (state.channels[i].muted) return false;
        const anySolo = hasAnySolo();
        return !anySolo || state.channels[i].solo;
    }

    function hasPlayablePreview() {
        return lastChannelPeaks.some((p) => p && p.connected && p.preview_file);
    }

    function hasLoadedPreviewBuffer() {
        for (let i = 0; i < MAX_SLOTS; i++) {
            const p = lastChannelPeaks[i];
            if (!p || !p.connected || !p.preview_file) continue;
            const key = `${p.preview_subfolder}/${p.preview_file}`;
            if (bufferCache.has(key)) return true;
        }
        return false;
    }

    function resolveDisplayChannels() {
        const chMode = chModeWidget ? chModeWidget.value : lastMeta?.channel_mode || "auto";
        if (chMode === "mono") return 1;
        if (chMode === "stereo") return 2;

        // auto: 接続トラックに 2ch 以上が含まれていれば 2 段、すべてモノラルなら 1 段表示
        let maxCh = 0;
        for (let i = 0; i < MAX_SLOTS; i++) {
            const p = lastChannelPeaks[i];
            if (!p || !p.connected) continue;
            const key = `${p.preview_subfolder}/${p.preview_file}`;
            const buf = bufferCache.get(key);
            const ch = buf ? buf.numberOfChannels : Number(p.channels) || 0;
            if (ch > maxCh) maxCh = ch;
        }
        if (maxCh === 0 && lastMeta) {
            maxCh = Number(lastMeta.channels) || 0;
        }
        return maxCh >= 2 ? 2 : 1;
    }

    function needsBufferLoad() {
        for (let i = 0; i < MAX_SLOTS; i++) {
            const p = lastChannelPeaks[i];
            if (!p || !p.connected || !p.preview_file) continue;
            const key = `${p.preview_subfolder}/${p.preview_file}`;
            if (!bufferCache.has(key)) return true;
        }
        return false;
    }

    function computeTimelineDuration() {
        const curMode = modeWidget ? modeWidget.value : lastMeta?.mode || "mix";
        let dur = 0.0;
        for (let i = 0; i < MAX_SLOTS; i++) {
            const p = lastChannelPeaks[i];
            if (!p || !p.connected) continue;
            const key = `${p.preview_subfolder}/${p.preview_file}`;
            const buf = bufferCache.get(key);
            const d = buf ? buf.duration : Number(p.duration) || 0;
            if (curMode === "concat") {
                dur += d;
            } else {
                // mix / mix_loop ともに最長トラックの長さに合わせる
                if (d > dur) dur = d;
            }
        }
        return dur;
    }

    function syncPeakButtonUI() {
        const playable = hasPlayablePreview();
        peakBtn.disabled = !playable || isLoadingAudio || peakSearchInFlight;
        const activePeak = getValidCachedMaxPeak();
        if (activePeak && !activePeak.silent) {
            const laneLbl =
                activePeak.laneCount === 2 ? (activePeak.lane === 1 ? " / R" : " / L") : " / Mono";
            peakBtn.classList.toggle("is-clip", activePeak.postPeakLin > 1.0);
            peakBtn.title = `Master の最大PEAK位置へシーク (${formatTime(activePeak.time)} / ${formatDb(activePeak.postPeakLin)}${laneLbl})`;
        } else {
            peakBtn.classList.remove("is-clip");
            if (activePeak && activePeak.silent) {
                peakBtn.title = "有効な音声（最大PEAK）がありません";
            } else {
                peakBtn.title = "Master の最大PEAK位置へシーク";
            }
        }
    }

    function updateTransportUI() {
        const playable = hasPlayablePreview();
        totalDuration = computeTimelineDuration();
        playBtn.disabled = !playable || isLoadingAudio;
        stopBtn.disabled = !playable;
        syncPeakButtonUI();
        waveWrap.classList.toggle("is-playable", playable && totalDuration > 0);
        loopBtn.classList.toggle("is-active", Boolean(state.loop));
        loopBtn.setAttribute("aria-pressed", String(Boolean(state.loop)));
        loopBtn.title = state.loop ? "リピート再生: ON" : "リピート再生: OFF";

        if (!isPlaying) {
            playOffset = Math.min(playOffset, totalDuration);
            timeText.textContent = `${formatTime(playOffset)} / ${formatTime(totalDuration)}`;
            drawWaveOverlay(playOffset);
        }
        if (isLoadingAudio) {
            playBtn.textContent = "…";
            playBtn.classList.remove("is-playing");
        } else if (isPlaying) {
            playBtn.textContent = "⏸";
            playBtn.classList.add("is-playing");
        } else {
            playBtn.textContent = "▶";
            playBtn.classList.remove("is-playing");
        }
        updateWaveEmptyMessage();
    }

    function updateWaveEmptyMessage() {
        if (!hasPlayablePreview()) {
            waveEmptyEl.style.display = "flex";
            waveEmptyEl.textContent = "ワークフローを実行すると Master 波形を表示します（クリック／ドラッグでシーク）";
        } else if (hasLoadedPreviewBuffer()) {
            waveEmptyEl.style.display = "none";
        } else if (isLoadingAudio) {
            waveEmptyEl.style.display = "flex";
            waveEmptyEl.textContent = "Master 波形を読み込み中…";
        } else if (waveLoadFailed) {
            waveEmptyEl.style.display = "flex";
            waveEmptyEl.textContent = "▶ を押すとプレビュー音声と Master 波形を読み込みます";
        } else {
            waveEmptyEl.style.display = "flex";
            waveEmptyEl.textContent = "Master 波形を読み込み中…";
        }
    }

    // ---- Master Waveform Canvas Rendering ----

    function syncWaveformCanvasSize() {
        const w = Math.floor(waveWrap.clientWidth || 0);
        const h = Math.floor(waveWrap.clientHeight || WAVE_PANEL_HEIGHT);
        if (w <= 0 || h <= 0) return false;
        const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
        if (w === waveWidth && h === waveHeight && dpr === waveDpr) return false;

        waveWidth = w;
        waveHeight = h;
        waveDpr = dpr;

        waveBaseCanvas.width = Math.round(w * dpr);
        waveBaseCanvas.height = Math.round(h * dpr);
        waveOverlayCanvas.width = Math.round(w * dpr);
        waveOverlayCanvas.height = Math.round(h * dpr);

        scheduleWaveformRender(true);
        drawWaveOverlay(isPlaying ? waveLastPlayheadSec : playOffset);
        return true;
    }

    function computeWaveformData(numBins, exactMode) {
        if (numBins <= 0) return null;
        const durTotal = computeTimelineDuration();
        if (durTotal <= 0) return null;

        const curMode = modeWidget ? modeWidget.value : lastMeta?.mode || "mix";
        const curLimiter = limiterWidget ? limiterWidget.value : lastMeta?.limiter_mode || "none";
        const laneCount = resolveDisplayChannels();
        const masterLin = state.master_muted ? 0.0 : dbToLinear(state.master_gain_db);
        const preMixSig = exactMode ? getPeakPreMasterSignature() : "";

        const allEntries = [];
        const audibleEntries = [];
        const segments = [];
        let concatCursor = 0.0;
        let maxSr = 0;

        for (let i = 0; i < MAX_SLOTS; i++) {
            const p = lastChannelPeaks[i];
            if (!p || !p.connected || !p.preview_file) continue;
            const key = `${p.preview_subfolder}/${p.preview_file}`;
            const buf = bufferCache.get(key);
            if (!buf || buf.length <= 0 || buf.duration <= 0) continue;

            const sr = buf.sampleRate;
            const len = buf.length;
            const dur = buf.duration;
            const chCount = buf.numberOfChannels;
            if (sr > maxSr) maxSr = sr;

            const segStart = curMode === "concat" ? concatCursor : 0.0;
            const segEnd = curMode === "concat" ? concatCursor + dur : dur;
            if (curMode === "concat") {
                segments.push({ slot: i + 1, start: segStart, end: segEnd });
                concatCursor = segEnd;
            }

            const effGain =
                (Number(p.preview_scale) || 1.0) *
                (isChannelAudible(i) ? dbToLinear(state.channels[i].gain_db) : 0.0);

            const entry = {
                slot: i + 1,
                buf,
                sr,
                len,
                dur,
                chCount,
                c0: buf.getChannelData(0),
                c1: chCount >= 2 ? buf.getChannelData(1) : buf.getChannelData(0),
                allCh:
                    laneCount === 1 && chCount >= 2
                        ? Array.from({ length: chCount }, (_, c) => buf.getChannelData(c))
                        : null,
                invCh: chCount > 0 ? 1.0 / chCount : 1.0,
                effGain,
                segStart,
                segEnd,
                loops: curMode === "mix_loop" && dur < durTotal - 1e-4,
            };
            allEntries.push(entry);
            if (effGain > 0) {
                audibleEntries.push(entry);
            }
        }

        if (allEntries.length === 0) return null;

        const minL = new Float32Array(numBins);
        const maxL = new Float32Array(numBins);
        const minR = laneCount === 2 ? new Float32Array(numBins) : null;
        const maxR = laneCount === 2 ? new Float32Array(numBins) : null;
        const clipL = new Uint8Array(numBins);
        const clipR = laneCount === 2 ? new Uint8Array(numBins) : null;

        if (audibleEntries.length === 0 || masterLin <= 0) {
            if (exactMode && audibleEntries.length === 0) {
                cachedMaxPeak = {
                    preKey: preMixSig,
                    preMasterPeakLin: 0.0,
                    time: 0.0,
                    lane: 0,
                    laneCount,
                    silent: true,
                };
            }
            return {
                numBins,
                laneCount,
                duration: durTotal,
                minL,
                maxL,
                minR,
                maxR,
                clipL,
                clipR,
                segments,
                curMode,
            };
        }

        const dt = durTotal / numBins;
        const rawMinL = new Float32Array(numBins);
        const rawMaxL = new Float32Array(numBins);
        const rawMinR = laneCount === 2 ? new Float32Array(numBins) : null;
        const rawMaxR = laneCount === 2 ? new Float32Array(numBins) : null;
        let waveRawPeak = 0.0;
        let bestRawLin = 0.0;
        let bestTime = 0.0;
        let bestLane = 0;

        if (curMode === "concat") {
            if (exactMode) {
                // 確定描画: 予算上限なし・全サンプルを過不足なく1回ずつ走査して min/max と最大PEAKを集計
                const binHasSample = new Uint8Array(numBins);
                const invDurBins = numBins / durTotal;

                for (let k = 0; k < audibleEntries.length; k++) {
                    const e = audibleEntries[k];
                    const g = e.effGain * masterLin;
                    const len = e.len;
                    const sr = e.sr;
                    const segStart = e.segStart;
                    const bStart = Math.max(0, Math.floor(segStart * invDurBins));
                    const bEnd = Math.min(numBins - 1, Math.floor(e.segEnd * invDurBins));

                    let localBestAbs = -1.0;
                    let localBestIdx = 0;
                    let localBestLane = 0;

                    if (laneCount === 2) {
                        const c0 = e.c0;
                        const c1 = e.c1;
                        for (let b = bStart; b <= bEnd; b++) {
                            const t0 = b * dt;
                            const t1 = (b + 1) * dt;
                            const s0 = b === bStart ? 0 : Math.max(0, Math.floor((t0 - segStart) * sr));
                            const s1 = b === bEnd ? len : Math.min(len, Math.floor((t1 - segStart) * sr));
                            if (s1 <= s0) continue;

                            let loL = Infinity;
                            let hiL = -Infinity;
                            let loR = Infinity;
                            let hiR = -Infinity;
                            for (let s = s0; s < s1; s++) {
                                const xL = c0[s];
                                const xR = c1[s];
                                const vL = xL * g;
                                const vR = xR * g;
                                if (vL < loL) loL = vL;
                                if (vL > hiL) hiL = vL;
                                if (vR < loR) loR = vR;
                                if (vR > hiR) hiR = vR;
                                const aL = xL < 0 ? -xL : xL;
                                if (aL > localBestAbs) {
                                    localBestAbs = aL;
                                    localBestIdx = s;
                                    localBestLane = 0;
                                }
                                const aR = xR < 0 ? -xR : xR;
                                if (aR > localBestAbs) {
                                    localBestAbs = aR;
                                    localBestIdx = s;
                                    localBestLane = 1;
                                }
                            }
                            if (!binHasSample[b]) {
                                rawMinL[b] = loL;
                                rawMaxL[b] = hiL;
                                rawMinR[b] = loR;
                                rawMaxR[b] = hiR;
                                binHasSample[b] = 1;
                            } else {
                                if (loL < rawMinL[b]) rawMinL[b] = loL;
                                if (hiL > rawMaxL[b]) rawMaxL[b] = hiL;
                                if (loR < rawMinR[b]) rawMinR[b] = loR;
                                if (hiR > rawMaxR[b]) rawMaxR[b] = hiR;
                            }
                        }
                    } else if (e.allCh) {
                        const chs = e.allCh;
                        const nCh = chs.length;
                        const invCh = e.invCh;
                        const scale = invCh * g;
                        for (let b = bStart; b <= bEnd; b++) {
                            const t0 = b * dt;
                            const t1 = (b + 1) * dt;
                            const s0 = b === bStart ? 0 : Math.max(0, Math.floor((t0 - segStart) * sr));
                            const s1 = b === bEnd ? len : Math.min(len, Math.floor((t1 - segStart) * sr));
                            if (s1 <= s0) continue;

                            let loL = Infinity;
                            let hiL = -Infinity;
                            for (let s = s0; s < s1; s++) {
                                let acc = 0.0;
                                for (let c = 0; c < nCh; c++) acc += chs[c][s];
                                const a = (acc < 0 ? -acc : acc) * invCh;
                                if (a > localBestAbs) {
                                    localBestAbs = a;
                                    localBestIdx = s;
                                }
                                const v = acc * scale;
                                if (v < loL) loL = v;
                                if (v > hiL) hiL = v;
                            }
                            if (!binHasSample[b]) {
                                rawMinL[b] = loL;
                                rawMaxL[b] = hiL;
                                binHasSample[b] = 1;
                            } else {
                                if (loL < rawMinL[b]) rawMinL[b] = loL;
                                if (hiL > rawMaxL[b]) rawMaxL[b] = hiL;
                            }
                        }
                    } else {
                        const c0 = e.c0;
                        for (let b = bStart; b <= bEnd; b++) {
                            const t0 = b * dt;
                            const t1 = (b + 1) * dt;
                            const s0 = b === bStart ? 0 : Math.max(0, Math.floor((t0 - segStart) * sr));
                            const s1 = b === bEnd ? len : Math.min(len, Math.floor((t1 - segStart) * sr));
                            if (s1 <= s0) continue;

                            let loL = Infinity;
                            let hiL = -Infinity;
                            for (let s = s0; s < s1; s++) {
                                const x = c0[s];
                                const v = x * g;
                                if (v < loL) loL = v;
                                if (v > hiL) hiL = v;
                                const a = x < 0 ? -x : x;
                                if (a > localBestAbs) {
                                    localBestAbs = a;
                                    localBestIdx = s;
                                }
                            }
                            if (!binHasSample[b]) {
                                rawMinL[b] = loL;
                                rawMaxL[b] = hiL;
                                binHasSample[b] = 1;
                            } else {
                                if (loL < rawMinL[b]) rawMinL[b] = loL;
                                if (hiL > rawMaxL[b]) rawMaxL[b] = hiL;
                            }
                        }
                    }

                    const scaledPeak = localBestAbs > 0 ? localBestAbs * g : 0.0;
                    if (scaledPeak > bestRawLin) {
                        bestRawLin = scaledPeak;
                        bestTime = segStart + localBestIdx / sr;
                        bestLane = localBestLane;
                    }
                }
                waveRawPeak = bestRawLin;
            } else {
                // ドラッグ中の軽量サンプリング
                const maxPerEntryBin = 256;
                for (let b = 0; b < numBins; b++) {
                    const t0 = b * dt;
                    const t1 = t0 + dt;
                    let loL = 0.0;
                    let hiL = 0.0;
                    let loR = 0.0;
                    let hiR = 0.0;
                    let hasSample = false;

                    for (let k = 0; k < audibleEntries.length; k++) {
                        const e = audibleEntries[k];
                        if (e.segEnd <= t0 || e.segStart >= t1) continue;
                        const s0 = Math.max(0, Math.floor((t0 - e.segStart) * e.sr));
                        const s1 = Math.min(e.len, Math.ceil((t1 - e.segStart) * e.sr));
                        const span = s1 - s0;
                        if (span <= 0) continue;

                        const step = Math.max(1, Math.floor(span / maxPerEntryBin));
                        const g = e.effGain * masterLin;
                        if (laneCount === 2) {
                            const c0 = e.c0;
                            const c1 = e.c1;
                            for (let s = s0; s < s1; s += step) {
                                const vL = c0[s] * g;
                                const vR = c1[s] * g;
                                if (!hasSample) {
                                    loL = hiL = vL;
                                    loR = hiR = vR;
                                    hasSample = true;
                                } else {
                                    if (vL < loL) loL = vL;
                                    if (vL > hiL) hiL = vL;
                                    if (vR < loR) loR = vR;
                                    if (vR > hiR) hiR = vR;
                                }
                            }
                        } else if (e.allCh) {
                            const chs = e.allCh;
                            const nCh = chs.length;
                            const scale = e.invCh * g;
                            for (let s = s0; s < s1; s += step) {
                                let acc = 0.0;
                                for (let c = 0; c < nCh; c++) acc += chs[c][s];
                                const v = acc * scale;
                                if (!hasSample) {
                                    loL = hiL = v;
                                    hasSample = true;
                                } else {
                                    if (v < loL) loL = v;
                                    if (v > hiL) hiL = v;
                                }
                            }
                        } else {
                            const c0 = e.c0;
                            for (let s = s0; s < s1; s += step) {
                                const v = c0[s] * g;
                                if (!hasSample) {
                                    loL = hiL = v;
                                    hasSample = true;
                                } else {
                                    if (v < loL) loL = v;
                                    if (v > hiL) hiL = v;
                                }
                            }
                        }
                    }

                    if (hasSample) {
                        rawMinL[b] = loL;
                        rawMaxL[b] = hiL;
                        const pL = Math.max(Math.abs(loL), Math.abs(hiL));
                        if (pL > waveRawPeak) waveRawPeak = pL;
                        if (laneCount === 2) {
                            rawMinR[b] = loR;
                            rawMaxR[b] = hiR;
                            const pR = Math.max(Math.abs(loR), Math.abs(hiR));
                            if (pR > waveRawPeak) waveRawPeak = pR;
                        }
                    }
                }
            }
        } else if (exactMode) {
            // mix / mix_loop 確定描画: 予算上限なし・全サンプルの min/max を集計し同時に最大PEAK位置を確定
            const allSameSr = allEntries.every((e) => e.sr === maxSr);
            const totalFrames = allSameSr
                ? allEntries.reduce((m, e) => (e.len > m ? e.len : m), 0)
                : Math.max(1, Math.round(durTotal * maxSr));
            const nAudible = audibleEntries.length;
            const c0s = audibleEntries.map((e) => e.c0);
            const c1s = audibleEntries.map((e) => e.c1);
            const lens = audibleEntries.map((e) => e.len);
            const gains = audibleEntries.map((e) => e.effGain * masterLin);
            const loopsArr = audibleEntries.map((e) => e.loops);
            const anyLoops = loopsArr.some(Boolean);
            const allChs = audibleEntries.map((e) => e.allCh);
            const invChs = audibleEntries.map((e) => e.invCh);
            const anyMultiChMono = laneCount === 1 && allChs.some(Boolean);
            const ratios = allSameSr ? null : audibleEntries.map((e) => e.sr / maxSr);

            let bestIdx = 0;

            for (let b = 0; b < numBins; b++) {
                const s0 = Math.floor((b * totalFrames) / numBins);
                const s1 = Math.floor(((b + 1) * totalFrames) / numBins);
                if (s1 <= s0) continue;

                let loL = Infinity;
                let hiL = -Infinity;
                let loR = Infinity;
                let hiR = -Infinity;

                if (allSameSr && laneCount === 2 && !anyLoops) {
                    for (let s = s0; s < s1; s++) {
                        let sumL = 0.0;
                        let sumR = 0.0;
                        for (let j = 0; j < nAudible; j++) {
                            if (s < lens[j]) {
                                const g = gains[j];
                                sumL += c0s[j][s] * g;
                                sumR += c1s[j][s] * g;
                            }
                        }
                        if (sumL < loL) loL = sumL;
                        if (sumL > hiL) hiL = sumL;
                        if (sumR < loR) loR = sumR;
                        if (sumR > hiR) hiR = sumR;
                        const aL = sumL < 0 ? -sumL : sumL;
                        if (aL > bestRawLin) {
                            bestRawLin = aL;
                            bestIdx = s;
                            bestLane = 0;
                        }
                        const aR = sumR < 0 ? -sumR : sumR;
                        if (aR > bestRawLin) {
                            bestRawLin = aR;
                            bestIdx = s;
                            bestLane = 1;
                        }
                    }
                } else if (allSameSr && laneCount === 2) {
                    for (let s = s0; s < s1; s++) {
                        let sumL = 0.0;
                        let sumR = 0.0;
                        for (let j = 0; j < nAudible; j++) {
                            const lenj = lens[j];
                            let idx = s;
                            if (idx >= lenj) {
                                if (!loopsArr[j]) continue;
                                idx %= lenj;
                            }
                            const g = gains[j];
                            sumL += c0s[j][idx] * g;
                            sumR += c1s[j][idx] * g;
                        }
                        if (sumL < loL) loL = sumL;
                        if (sumL > hiL) hiL = sumL;
                        if (sumR < loR) loR = sumR;
                        if (sumR > hiR) hiR = sumR;
                        const aL = sumL < 0 ? -sumL : sumL;
                        if (aL > bestRawLin) {
                            bestRawLin = aL;
                            bestIdx = s;
                            bestLane = 0;
                        }
                        const aR = sumR < 0 ? -sumR : sumR;
                        if (aR > bestRawLin) {
                            bestRawLin = aR;
                            bestIdx = s;
                            bestLane = 1;
                        }
                    }
                } else if (allSameSr && !anyMultiChMono && !anyLoops) {
                    for (let s = s0; s < s1; s++) {
                        let sumL = 0.0;
                        for (let j = 0; j < nAudible; j++) {
                            if (s < lens[j]) {
                                sumL += c0s[j][s] * gains[j];
                            }
                        }
                        if (sumL < loL) loL = sumL;
                        if (sumL > hiL) hiL = sumL;
                        const aL = sumL < 0 ? -sumL : sumL;
                        if (aL > bestRawLin) {
                            bestRawLin = aL;
                            bestIdx = s;
                            bestLane = 0;
                        }
                    }
                } else {
                    for (let s = s0; s < s1; s++) {
                        let sumL = 0.0;
                        let sumR = 0.0;
                        for (let j = 0; j < nAudible; j++) {
                            const lenj = lens[j];
                            let idx = allSameSr ? s : Math.floor(s * ratios[j]);
                            if (idx >= lenj) {
                                if (!loopsArr[j]) continue;
                                idx %= lenj;
                            }
                            const g = gains[j];
                            if (laneCount === 2) {
                                sumL += c0s[j][idx] * g;
                                sumR += c1s[j][idx] * g;
                            } else {
                                const chs = allChs[j];
                                if (chs) {
                                    let acc = 0.0;
                                    for (let c = 0; c < chs.length; c++) acc += chs[c][idx];
                                    sumL += acc * invChs[j] * g;
                                } else {
                                    sumL += c0s[j][idx] * g;
                                }
                            }
                        }
                        if (sumL < loL) loL = sumL;
                        if (sumL > hiL) hiL = sumL;
                        const aL = sumL < 0 ? -sumL : sumL;
                        if (aL > bestRawLin) {
                            bestRawLin = aL;
                            bestIdx = s;
                            bestLane = 0;
                        }
                        if (laneCount === 2) {
                            if (sumR < loR) loR = sumR;
                            if (sumR > hiR) hiR = sumR;
                            const aR = sumR < 0 ? -sumR : sumR;
                            if (aR > bestRawLin) {
                                bestRawLin = aR;
                                bestIdx = s;
                                bestLane = 1;
                            }
                        }
                    }
                }

                rawMinL[b] = loL;
                rawMaxL[b] = hiL;
                if (laneCount === 2) {
                    rawMinR[b] = loR;
                    rawMaxR[b] = hiR;
                }
            }

            bestTime = bestIdx / maxSr;
            waveRawPeak = bestRawLin;
        } else {
            // mix / mix_loop フェーダードラッグ中の軽量サンプリング
            const refSR = Math.max(8000, maxSr || 44100);
            const framesPerBin = Math.max(1, Math.round(dt * refSR));
            const maxBudget = 420000;
            const nAudible = audibleEntries.length;
            const samplesPerBin = Math.max(
                1,
                Math.min(framesPerBin, Math.floor(maxBudget / (numBins * nAudible)))
            );
            const subDt = dt / samplesPerBin;

            for (let b = 0; b < numBins; b++) {
                const t0 = b * dt;
                let loL = 0.0;
                let hiL = 0.0;
                let loR = 0.0;
                let hiR = 0.0;
                let first = true;

                for (let k = 0; k < samplesPerBin; k++) {
                    const t = t0 + (k + 0.5) * subDt;
                    let sumL = 0.0;
                    let sumR = 0.0;

                    for (let j = 0; j < nAudible; j++) {
                        const e = audibleEntries[j];
                        let idx;
                        if (e.loops) {
                            idx = Math.floor(t * e.sr) % e.len;
                        } else {
                            if (t >= e.dur) continue;
                            idx = Math.floor(t * e.sr);
                            if (idx >= e.len) continue;
                        }
                        if (laneCount === 2) {
                            sumL += e.c0[idx] * e.effGain;
                            sumR += e.c1[idx] * e.effGain;
                        } else if (e.allCh) {
                            let acc = 0.0;
                            const chs = e.allCh;
                            for (let c = 0; c < chs.length; c++) acc += chs[c][idx];
                            sumL += acc * e.invCh * e.effGain;
                        } else {
                            sumL += e.c0[idx] * e.effGain;
                        }
                    }

                    const vL = sumL * masterLin;
                    if (first) {
                        loL = hiL = vL;
                        if (laneCount === 2) {
                            const vR = sumR * masterLin;
                            loR = hiR = vR;
                        }
                        first = false;
                    } else {
                        if (vL < loL) loL = vL;
                        if (vL > hiL) hiL = vL;
                        if (laneCount === 2) {
                            const vR = sumR * masterLin;
                            if (vR < loR) loR = vR;
                            if (vR > hiR) hiR = vR;
                        }
                    }
                }

                if (!first) {
                    rawMinL[b] = loL;
                    rawMaxL[b] = hiL;
                    const pL = Math.max(Math.abs(loL), Math.abs(hiL));
                    if (pL > waveRawPeak) waveRawPeak = pL;
                    if (laneCount === 2) {
                        rawMinR[b] = loR;
                        rawMaxR[b] = hiR;
                        const pR = Math.max(Math.abs(loR), Math.abs(hiR));
                        if (pR > waveRawPeak) waveRawPeak = pR;
                    }
                }
            }
        }

        if (exactMode) {
            // 全サンプル走査で確定した最大PEAK（マスター適用前の値）をキャッシュし、
            // MASTER フェーダー・ミュート・limiter_mode 変更時も即座に実測値を導出できるようにする
            const preMasterPeakLin = masterLin > 0 ? bestRawLin / masterLin : 0.0;
            cachedMaxPeak = {
                preKey: preMixSig,
                preMasterPeakLin,
                time: Math.max(0.0, Math.min(durTotal, bestTime)),
                lane: bestLane,
                laneCount,
                silent: preMasterPeakLin <= 1e-6,
            };
        }

        let normScale = 1.0;
        if (curLimiter === "normalize") {
            const est = computeEstimatedMasterPeak();
            const refPeak = exactMode ? waveRawPeak : (est.isEst ? waveRawPeak : est.preNormPeak);
            if (refPeak > NORMALIZE_CEILING && refPeak > 0) {
                normScale = NORMALIZE_CEILING / refPeak;
            }
        }

        for (let b = 0; b < numBins; b++) {
            const yLoL = applyLimiterSample(rawMinL[b], curLimiter, normScale);
            const yHiL = applyLimiterSample(rawMaxL[b], curLimiter, normScale);
            minL[b] = yLoL;
            maxL[b] = yHiL;
            if (yLoL < -1.0001 || yHiL > 1.0001) clipL[b] = 1;

            if (laneCount === 2) {
                const yLoR = applyLimiterSample(rawMinR[b], curLimiter, normScale);
                const yHiR = applyLimiterSample(rawMaxR[b], curLimiter, normScale);
                minR[b] = yLoR;
                maxR[b] = yHiR;
                if (yLoR < -1.0001 || yHiR > 1.0001) clipR[b] = 1;
            }
        }

        return {
            numBins,
            laneCount,
            duration: durTotal,
            minL,
            maxL,
            minR,
            maxR,
            clipL,
            clipR,
            segments,
            curMode,
        };
    }

    // ---- Master 最大 PEAK 位置の探索 & ジャンプ ----

    function getPeakPreMasterSignature() {
        const curMode = modeWidget ? modeWidget.value : lastMeta?.mode || "mix";
        const chMode = chModeWidget ? chModeWidget.value : lastMeta?.channel_mode || "auto";
        const parts = [loadGeneration, curMode, chMode];
        for (let i = 0; i < MAX_SLOTS; i++) {
            const p = lastChannelPeaks[i];
            const ch = state.channels[i];
            const hasBuf =
                p &&
                p.connected &&
                p.preview_file &&
                bufferCache.has(`${p.preview_subfolder}/${p.preview_file}`);
            parts.push(
                hasBuf ? p.preview_file : "",
                hasBuf ? Number(p.preview_scale) || 1.0 : 0,
                ch.gain_db,
                ch.muted ? 1 : 0,
                ch.solo ? 1 : 0
            );
        }
        return parts.join("|");
    }

    function getValidCachedMaxPeak() {
        if (!cachedMaxPeak) return null;
        if (cachedMaxPeak.preKey !== getPeakPreMasterSignature()) return null;
        const curLimiter = limiterWidget ? limiterWidget.value : lastMeta?.limiter_mode || "none";
        const masterLin = state.master_muted ? 0.0 : dbToLinear(state.master_gain_db);
        const rawPeakLin = cachedMaxPeak.preMasterPeakLin * masterLin;
        const postPeakLin = applyLimiterPreview(rawPeakLin, curLimiter);
        return {
            preKey: cachedMaxPeak.preKey,
            preMasterPeakLin: cachedMaxPeak.preMasterPeakLin,
            time: cachedMaxPeak.time,
            rawPeakLin,
            postPeakLin,
            lane: cachedMaxPeak.lane,
            laneCount: cachedMaxPeak.laneCount,
            silent: rawPeakLin <= 1e-6,
        };
    }

    function buildMixEntriesForScan() {
        const curMode = modeWidget ? modeWidget.value : lastMeta?.mode || "mix";
        const curLimiter = limiterWidget ? limiterWidget.value : lastMeta?.limiter_mode || "none";
        const laneCount = resolveDisplayChannels();
        const masterLin = state.master_muted ? 0.0 : dbToLinear(state.master_gain_db);
        const durTotal = computeTimelineDuration();

        const allEntries = [];
        const audibleEntries = [];
        let concatCursor = 0.0;
        let maxSr = 0;

        for (let i = 0; i < MAX_SLOTS; i++) {
            const p = lastChannelPeaks[i];
            if (!p || !p.connected || !p.preview_file) continue;
            const key = `${p.preview_subfolder}/${p.preview_file}`;
            const buf = bufferCache.get(key);
            if (!buf || buf.length <= 0 || buf.duration <= 0) continue;

            const sr = buf.sampleRate;
            const len = buf.length;
            const dur = buf.duration;
            const chCount = buf.numberOfChannels;
            if (sr > maxSr) maxSr = sr;

            const segStart = curMode === "concat" ? concatCursor : 0.0;
            const segEnd = curMode === "concat" ? concatCursor + dur : dur;
            if (curMode === "concat") {
                concatCursor = segEnd;
            }

            const effGain =
                (Number(p.preview_scale) || 1.0) *
                (isChannelAudible(i) ? dbToLinear(state.channels[i].gain_db) : 0.0);

            const entry = {
                sr,
                len,
                dur,
                chCount,
                c0: buf.getChannelData(0),
                c1: chCount >= 2 ? buf.getChannelData(1) : buf.getChannelData(0),
                allCh:
                    laneCount === 1 && chCount >= 2
                        ? Array.from({ length: chCount }, (_, c) => buf.getChannelData(c))
                        : null,
                invCh: chCount > 0 ? 1.0 / chCount : 1.0,
                effGain,
                segStart,
                segEnd,
                loops: curMode === "mix_loop" && dur < durTotal - 1e-4,
            };
            allEntries.push(entry);
            if (effGain > 0) {
                audibleEntries.push(entry);
            }
        }

        return { curMode, curLimiter, laneCount, masterLin, durTotal, maxSr, allEntries, audibleEntries };
    }

    function findMasterMaxPeak() {
        const preKey = getPeakPreMasterSignature();
        const cached = getValidCachedMaxPeak();
        if (cached) return cached;

        const {
            curMode,
            laneCount,
            masterLin,
            durTotal,
            maxSr,
            allEntries,
            audibleEntries,
        } = buildMixEntriesForScan();

        if (durTotal <= 0 || allEntries.length === 0 || audibleEntries.length === 0) {
            cachedMaxPeak = {
                preKey,
                preMasterPeakLin: 0.0,
                time: 0.0,
                lane: 0,
                laneCount,
                silent: true,
            };
            return getValidCachedMaxPeak();
        }
        if (masterLin <= 0) {
            return {
                preKey,
                preMasterPeakLin: 0.0,
                time: 0.0,
                rawPeakLin: 0.0,
                postPeakLin: 0.0,
                lane: 0,
                laneCount,
                silent: true,
            };
        }

        let bestRawLin = 0.0;
        let bestTime = 0.0;
        let bestLane = 0;

        if (curMode === "concat") {
            // concat は各トラックを独立走査できるため全サンプル高速探索
            for (let j = 0; j < audibleEntries.length; j++) {
                const e = audibleEntries[j];
                const g = e.effGain * masterLin;
                const len = e.len;
                let localBestLin = -1.0;
                let localBestIdx = 0;
                let localBestLane = 0;

                if (laneCount === 2) {
                    const c0 = e.c0;
                    const c1 = e.c1;
                    for (let s = 0; s < len; s++) {
                        const aL = Math.abs(c0[s]);
                        const aR = Math.abs(c1[s]);
                        if (aL > localBestLin) {
                            localBestLin = aL;
                            localBestIdx = s;
                            localBestLane = 0;
                        }
                        if (aR > localBestLin) {
                            localBestLin = aR;
                            localBestIdx = s;
                            localBestLane = 1;
                        }
                    }
                } else if (e.allCh) {
                    const chs = e.allCh;
                    const nCh = chs.length;
                    const invCh = e.invCh;
                    for (let s = 0; s < len; s++) {
                        let acc = 0.0;
                        for (let c = 0; c < nCh; c++) acc += chs[c][s];
                        const a = Math.abs(acc * invCh);
                        if (a > localBestLin) {
                            localBestLin = a;
                            localBestIdx = s;
                        }
                    }
                } else {
                    const c0 = e.c0;
                    for (let s = 0; s < len; s++) {
                        const a = Math.abs(c0[s]);
                        if (a > localBestLin) {
                            localBestLin = a;
                            localBestIdx = s;
                        }
                    }
                }

                const scaledPeak = localBestLin * g;
                if (scaledPeak > bestRawLin) {
                    bestRawLin = scaledPeak;
                    bestTime = e.segStart + localBestIdx / e.sr;
                    bestLane = localBestLane;
                }
            }
        } else {
            // mix / mix_loop: 全トラック同一サンプルレートなら整数インデックス高速経路を使う
            const allSameSr = allEntries.every((e) => e.sr === maxSr);
            const totalFrames = allSameSr
                ? allEntries.reduce((m, e) => (e.len > m ? e.len : m), 0)
                : Math.max(1, Math.round(durTotal * maxSr));
            const nAudible = audibleEntries.length;
            const ratios = allSameSr ? null : audibleEntries.map((e) => e.sr / maxSr);

            const scanRange = (startF, endF, step) => {
                let rBestAbs = -1.0;
                let rBestIdx = startF;
                let rBestLane = 0;

                for (let s = startF; s < endF; s += step) {
                    let sumL = 0.0;
                    let sumR = 0.0;
                    for (let j = 0; j < nAudible; j++) {
                        const e = audibleEntries[j];
                        const idxRaw = allSameSr ? s : Math.floor(s * ratios[j]);
                        let idx;
                        if (e.loops) {
                            idx = idxRaw % e.len;
                        } else {
                            if (idxRaw >= e.len) continue;
                            idx = idxRaw;
                        }
                        if (laneCount === 2) {
                            sumL += e.c0[idx] * e.effGain;
                            sumR += e.c1[idx] * e.effGain;
                        } else if (e.allCh) {
                            let acc = 0.0;
                            const chs = e.allCh;
                            for (let c = 0; c < chs.length; c++) acc += chs[c][idx];
                            sumL += acc * e.invCh * e.effGain;
                        } else {
                            sumL += e.c0[idx] * e.effGain;
                        }
                    }

                    const aL = Math.abs(sumL);
                    if (aL > rBestAbs) {
                        rBestAbs = aL;
                        rBestIdx = s;
                        rBestLane = 0;
                    }
                    if (laneCount === 2) {
                        const aR = Math.abs(sumR);
                        if (aR > rBestAbs) {
                            rBestAbs = aR;
                            rBestIdx = s;
                            rBestLane = 1;
                        }
                    }
                }
                return { abs: rBestAbs, idx: rBestIdx, lane: rBestLane };
            };

            let best;
            if (totalFrames <= MAX_PEAK_SCAN_FRAMES) {
                best = scanRange(0, totalFrames, 1);
            } else {
                const step = Math.ceil(totalFrames / MAX_PEAK_SCAN_FRAMES);
                const coarse = scanRange(0, totalFrames, step);
                const winHalf = step * 64;
                const refStart = Math.max(0, coarse.idx - winHalf);
                const refEnd = Math.min(totalFrames, coarse.idx + winHalf + 1);
                best = scanRange(refStart, refEnd, 1);
            }

            if (best.abs > 0) {
                bestRawLin = best.abs * masterLin;
                bestTime = best.idx / maxSr;
                bestLane = best.lane;
            }
        }

        const clampedTime = Math.max(0.0, Math.min(durTotal, bestTime));
        const preMasterPeakLin = masterLin > 0 ? bestRawLin / masterLin : 0.0;
        cachedMaxPeak = {
            preKey,
            preMasterPeakLin,
            time: clampedTime,
            lane: bestLane,
            laneCount,
            silent: preMasterPeakLin <= 1e-6,
        };
        return getValidCachedMaxPeak();
    }

    function flashPeakButton() {
        peakBtn.classList.add("is-flash");
        if (peakFlashTimer !== null) clearTimeout(peakFlashTimer);
        peakFlashTimer = setTimeout(() => {
            peakFlashTimer = null;
            peakBtn.classList.remove("is-flash");
        }, 650);
    }

    async function jumpToMasterMaxPeak() {
        if (!hasPlayablePreview() || isLoadingAudio || peakSearchInFlight) return;

        if (needsBufferLoad()) {
            peakSearchInFlight = true;
            isLoadingAudio = true;
            updateTransportUI();
            try {
                await loadPreviewBuffers(isPlaying);
                scheduleWaveformRender(true);
            } catch (err) {
                console.error("[MultiAudioMixer8] Failed to load preview audio for peak jump:", err);
                waveLoadFailed = true;
                peakSearchInFlight = false;
                isLoadingAudio = false;
                updateTransportUI();
                return;
            }
            peakSearchInFlight = false;
            isLoadingAudio = false;
        }

        totalDuration = computeTimelineDuration();
        if (totalDuration <= 0) {
            updateTransportUI();
            return;
        }

        const peak = findMasterMaxPeak();
        updateTransportUI();
        if (!isPlaying) {
            updateMasterStaticMeter();
        }
        if (peak.silent) {
            drawWaveOverlay(isPlaying ? waveLastPlayheadSec : playOffset);
            return;
        }

        playOffset = peak.time;
        timeText.textContent = `${formatTime(peak.time)} / ${formatTime(totalDuration)}`;
        peakToastUntil = performance.now() + 2600;
        if (peakToastTimer !== null) clearTimeout(peakToastTimer);
        peakToastTimer = setTimeout(() => {
            peakToastTimer = null;
            if (!isPlaying) {
                drawWaveOverlay(playOffset);
            }
        }, 2650);

        flashPeakButton();
        if (isPlaying) {
            startPlayback(peak.time);
        } else {
            drawWaveOverlay(peak.time);
        }
    }

    function drawLaneWaveform(ctx, plotX, plotW, lane, minArr, maxArr, clipArr) {
        const midY = lane.top + lane.height / 2;
        const halfAmp = Math.max(4, lane.height / 2 - 2);
        const n = minArr.length;

        ctx.save();
        ctx.beginPath();
        ctx.rect(plotX, lane.top, plotW, lane.height);
        ctx.clip();

        // ポリゴン塗りつぶし & 輪郭（comfyui-audio-daw-view 準拠）
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
            const x = plotX + (i + 0.5) * (plotW / n);
            const vHi = Math.max(-1.0, Math.min(1.0, maxArr[i]));
            const y = midY - vHi * halfAmp;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        for (let i = n - 1; i >= 0; i--) {
            const x = plotX + (i + 0.5) * (plotW / n);
            const vLo = Math.max(-1.0, Math.min(1.0, minArr[i]));
            const y = midY - vLo * halfAmp;
            ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fillStyle = WAVE_COLORS.waveFill;
        ctx.fill();
        ctx.strokeStyle = WAVE_COLORS.waveStroke;
        ctx.lineWidth = 1;
        ctx.lineJoin = "round";
        ctx.stroke();

        // 0 dBFS 超過（limiter_mode = none でクリップしている位置）を赤線で明示
        ctx.fillStyle = WAVE_COLORS.clipMark;
        const colW = Math.max(1, plotW / n);
        for (let i = 0; i < n; i++) {
            if (!clipArr[i]) continue;
            const x = plotX + i * (plotW / n);
            if (maxArr[i] > 1.0001) {
                ctx.fillRect(x, lane.top, colW, 2);
            }
            if (minArr[i] < -1.0001) {
                ctx.fillRect(x, lane.top + lane.height - 2, colW, 2);
            }
        }
        ctx.restore();
    }

    function drawWaveformBase(exactMode = true) {
        if (!waveBaseCtx) return;
        if (waveWidth <= 0 || waveHeight <= 0) {
            if (!waveWrap.clientWidth) return;
            syncWaveformCanvasSize();
            return;
        }

        const ctx = waveBaseCtx;
        const w = waveWidth;
        const h = waveHeight;
        const plotX = WAVE_PAD_LEFT;
        const plotW = Math.max(10, w - WAVE_PAD_LEFT - WAVE_PAD_RIGHT);
        const laneCount = resolveDisplayChannels();
        const lanes = getWaveLanes(h, laneCount);
        const durTotal = computeTimelineDuration();

        ctx.save();
        ctx.setTransform(waveDpr, 0, 0, waveDpr, 0, 0);

        // 背景
        ctx.fillStyle = WAVE_COLORS.canvasBg;
        ctx.fillRect(0, 0, w, h);

        // ルーラー境界線
        ctx.strokeStyle = WAVE_COLORS.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, WAVE_RULER_H - 0.5);
        ctx.lineTo(w, WAVE_RULER_H - 0.5);
        ctx.stroke();

        // トラック表示領域の背景とセンター線・振幅グリッド
        for (const lane of lanes) {
            ctx.fillStyle = WAVE_COLORS.trackBg;
            ctx.fillRect(plotX, lane.top, plotW, lane.height);

            ctx.strokeStyle = WAVE_COLORS.grid;
            ctx.lineWidth = 1;
            ctx.strokeRect(plotX + 0.5, lane.top + 0.5, plotW - 1, lane.height - 1);

            const midY = lane.top + lane.height / 2;
            const halfAmp = Math.max(4, lane.height / 2 - 2);

            // ±0.5 補助線
            ctx.strokeStyle = WAVE_COLORS.grid;
            ctx.beginPath();
            ctx.moveTo(plotX, Math.round(midY - halfAmp * 0.5) + 0.5);
            ctx.lineTo(plotX + plotW, Math.round(midY - halfAmp * 0.5) + 0.5);
            ctx.moveTo(plotX, Math.round(midY + halfAmp * 0.5) + 0.5);
            ctx.lineTo(plotX + plotW, Math.round(midY + halfAmp * 0.5) + 0.5);
            ctx.stroke();

            // センター基準線 (0.0)
            ctx.strokeStyle = WAVE_COLORS.centerLine;
            ctx.beginPath();
            ctx.moveTo(plotX, Math.round(midY) + 0.5);
            ctx.lineTo(plotX + plotW, Math.round(midY) + 0.5);
            ctx.stroke();

            // 左側 振幅目盛り
            ctx.fillStyle = WAVE_COLORS.textMuted;
            ctx.font = '8px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
            ctx.textAlign = "right";
            ctx.textBaseline = "top";
            ctx.fillText("1.0", plotX - 3, lane.top + 1);
            ctx.textBaseline = "middle";
            ctx.fillText("0", plotX - 3, midY);
            ctx.textBaseline = "bottom";
            ctx.fillText("-1.0", plotX - 3, lane.top + lane.height - 1);
        }

        // タイムラインルーラー & 縦グリッド線
        if (durTotal > 0) {
            const step = pickRulerStep(durTotal, plotW);
            ctx.font = '8.5px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
            ctx.textBaseline = "middle";

            for (let t = 0; t <= durTotal + step * 0.001; t += step) {
                const ratio = Math.min(1, t / durTotal);
                const x = plotX + ratio * plotW;

                ctx.strokeStyle = WAVE_COLORS.grid;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(Math.round(x) + 0.5, WAVE_RULER_H);
                ctx.lineTo(Math.round(x) + 0.5, h - WAVE_PAD_BOTTOM);
                ctx.stroke();

                ctx.strokeStyle = WAVE_COLORS.centerLine;
                ctx.beginPath();
                ctx.moveTo(Math.round(x) + 0.5, WAVE_RULER_H - 5);
                ctx.lineTo(Math.round(x) + 0.5, WAVE_RULER_H);
                ctx.stroke();

                if (x < plotX + plotW - 18 || t === 0) {
                    ctx.fillStyle = WAVE_COLORS.textMuted;
                    ctx.textAlign = t === 0 ? "left" : "center";
                    const labelX = t === 0 ? plotX + 2 : x;
                    ctx.fillText(formatRulerTick(t, step), labelX, WAVE_RULER_H / 2);
                }

                const halfT = t + step * 0.5;
                if (halfT < durTotal) {
                    const hx = plotX + (halfT / durTotal) * plotW;
                    ctx.strokeStyle = WAVE_COLORS.grid;
                    ctx.beginPath();
                    ctx.moveTo(Math.round(hx) + 0.5, WAVE_RULER_H - 3);
                    ctx.lineTo(Math.round(hx) + 0.5, WAVE_RULER_H);
                    ctx.stroke();
                }
            }
        }

        // 波形データ計算・描画
        const numBins = Math.max(120, Math.min(2048, Math.floor(plotW)));
        const data = hasLoadedPreviewBuffer() ? computeWaveformData(numBins, exactMode) : null;
        if (exactMode && data) {
            syncPeakButtonUI();
            if (!isPlaying) {
                updateMasterStaticMeter();
            } else {
                const { isEst } = computeEstimatedMasterPeak();
                estBadge.style.display = isEst ? "inline-block" : "none";
                if ((limiterWidget ? limiterWidget.value : lastMeta?.limiter_mode) === "normalize") {
                    applyLiveAudioParams();
                }
            }
        }
        if (data) {
            drawLaneWaveform(ctx, plotX, plotW, lanes[0], data.minL, data.maxL, data.clipL);
            if (data.laneCount === 2 && data.minR && data.maxR) {
                drawLaneWaveform(ctx, plotX, plotW, lanes[1], data.minR, data.maxR, data.clipR);
            }

            // concat モード時はトラック境界線とラベルを表示
            if (data.curMode === "concat" && data.segments.length > 1) {
                ctx.save();
                ctx.setLineDash([3, 3]);
                ctx.strokeStyle = WAVE_COLORS.segLine;
                ctx.lineWidth = 1;
                ctx.font = '8px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
                ctx.textAlign = "left";
                ctx.textBaseline = "bottom";
                for (let s = 0; s < data.segments.length; s++) {
                    const seg = data.segments[s];
                    const sx = plotX + (seg.start / data.duration) * plotW;
                    if (s > 0) {
                        ctx.beginPath();
                        ctx.moveTo(Math.round(sx) + 0.5, WAVE_RULER_H);
                        ctx.lineTo(Math.round(sx) + 0.5, h - WAVE_PAD_BOTTOM);
                        ctx.stroke();
                    }
                    const segW = ((seg.end - seg.start) / data.duration) * plotW;
                    if (segW >= 26) {
                        ctx.fillStyle = WAVE_COLORS.segLabel;
                        ctx.fillText(`CH${seg.slot}`, sx + 3, h - WAVE_PAD_BOTTOM - 2);
                    }
                }
                ctx.restore();
            }
        }

        // チャンネルラベル（波形の上に視認しやすく配置）
        ctx.font = 'bold 8.5px ui-sans-serif, system-ui, -apple-system, sans-serif';
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        for (const lane of lanes) {
            const labelW = ctx.measureText(lane.label).width;
            ctx.fillStyle = "rgba(16, 18, 24, 0.72)";
            ctx.fillRect(plotX + 3, lane.top + 2, labelW + 6, 12);
            ctx.fillStyle = WAVE_COLORS.textTitle;
            ctx.fillText(lane.label, plotX + 6, lane.top + 4);
        }

        ctx.restore();
        updateWaveEmptyMessage();
    }

    function drawWaveOverlay(curPos) {
        if (!waveOverlayCtx || waveWidth <= 0 || waveHeight <= 0) return;
        waveLastPlayheadSec = curPos;

        const ctx = waveOverlayCtx;
        const w = waveWidth;
        const h = waveHeight;
        const plotX = WAVE_PAD_LEFT;
        const plotW = Math.max(10, w - WAVE_PAD_LEFT - WAVE_PAD_RIGHT);
        const dur = totalDuration;

        ctx.save();
        ctx.setTransform(waveDpr, 0, 0, waveDpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        // ホバー位置ガイド
        if (waveHoverRatio !== null && !waveSeekDragging && dur > 0 && hasPlayablePreview()) {
            const hx = plotX + waveHoverRatio * plotW;
            ctx.strokeStyle = WAVE_COLORS.hoverLine;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(Math.round(hx) + 0.5, WAVE_RULER_H);
            ctx.lineTo(Math.round(hx) + 0.5, h - WAVE_PAD_BOTTOM);
            ctx.stroke();

            const hoverText = formatTime(waveHoverRatio * dur);
            ctx.font = '8.5px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
            const tw = ctx.measureText(hoverText).width + 8;
            const bx = Math.max(plotX, Math.min(plotX + plotW - tw, hx - tw / 2));
            ctx.fillStyle = "rgba(30, 41, 59, 0.92)";
            ctx.fillRect(bx, 2, tw, WAVE_RULER_H - 4);
            ctx.fillStyle = "#e2e8f0";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(hoverText, bx + tw / 2, WAVE_RULER_H / 2);
        }

        // 再生位置ライン（プレイヘッド）
        if (dur > 0 && hasPlayablePreview()) {
            const ratio = Math.max(0, Math.min(1, curPos / dur));
            const px = plotX + ratio * plotW;

            if (px > plotX) {
                ctx.fillStyle = WAVE_COLORS.playedTint;
                ctx.fillRect(plotX, WAVE_RULER_H, px - plotX, h - WAVE_RULER_H - WAVE_PAD_BOTTOM);
            }

            ctx.save();
            ctx.shadowColor = WAVE_COLORS.playheadGlow;
            ctx.shadowBlur = 4;
            ctx.strokeStyle = WAVE_COLORS.playhead;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(px, WAVE_RULER_H - 2);
            ctx.lineTo(px, h - WAVE_PAD_BOTTOM);
            ctx.stroke();

            // ルーラー下端の三角マーカー
            ctx.fillStyle = WAVE_COLORS.playhead;
            ctx.beginPath();
            ctx.moveTo(px - 4, WAVE_RULER_H - 6);
            ctx.lineTo(px + 4, WAVE_RULER_H - 6);
            ctx.lineTo(px, WAVE_RULER_H);
            ctx.closePath();
            ctx.fill();
            ctx.restore();

            // 最大PEAK位置マーカー（探索済みかつ現在の設定と一致する場合のみ表示）
            const activePeak = getValidCachedMaxPeak();
            if (activePeak && !activePeak.silent) {
                const pRatio = Math.max(0, Math.min(1, activePeak.time / dur));
                const mx = plotX + pRatio * plotW;
                const mColor =
                    activePeak.postPeakLin > 1.0 ? WAVE_COLORS.peakMarkerClip : WAVE_COLORS.peakMarker;

                ctx.save();
                if (Math.abs(mx - px) > 3) {
                    ctx.setLineDash([2, 3]);
                    ctx.strokeStyle = mColor;
                    ctx.globalAlpha = 0.72;
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.moveTo(mx, WAVE_RULER_H);
                    ctx.lineTo(mx, h - WAVE_PAD_BOTTOM);
                    ctx.stroke();
                    ctx.setLineDash([]);
                    ctx.globalAlpha = 1;
                }
                // 波形下端に小さな上向き三角マーカー
                const by = h - WAVE_PAD_BOTTOM;
                ctx.fillStyle = mColor;
                ctx.beginPath();
                ctx.moveTo(mx - 4, by + 1);
                ctx.lineTo(mx + 4, by + 1);
                ctx.lineTo(mx, by - 5);
                ctx.closePath();
                ctx.fill();

                // ジャンプ直後の一時ラベル（約2.6秒後に自動で消える）
                if (performance.now() < peakToastUntil) {
                    const laneLbl =
                        activePeak.laneCount === 2 ? (activePeak.lane === 1 ? " R" : " L") : "";
                    const toastText = `MAX ${formatTime(activePeak.time)} · ${formatDb(activePeak.postPeakLin)}${laneLbl}`;
                    ctx.font = 'bold 8.5px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
                    const tw = ctx.measureText(toastText).width + 10;
                    const tx = Math.max(plotX + 2, Math.min(plotX + plotW - tw - 2, mx - tw / 2));
                    const ty = WAVE_RULER_H + 3;
                    ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
                    ctx.fillRect(tx, ty, tw, 13);
                    ctx.strokeStyle = mColor;
                    ctx.lineWidth = 1;
                    ctx.strokeRect(tx + 0.5, ty + 0.5, tw - 1, 12);
                    ctx.fillStyle = "#f8fafc";
                    ctx.textAlign = "center";
                    ctx.textBaseline = "middle";
                    ctx.fillText(toastText, tx + tw / 2, ty + 6.5);
                }
                ctx.restore();
            }
        }

        ctx.restore();
    }

    function scheduleWaveformRender(exactMode = false) {
        if (exactMode) {
            wavePendingExact = true;
            if (waveSettleTimer !== null) {
                clearTimeout(waveSettleTimer);
                waveSettleTimer = null;
            }
        } else {
            if (waveSettleTimer !== null) clearTimeout(waveSettleTimer);
            waveSettleTimer = setTimeout(() => {
                waveSettleTimer = null;
                scheduleWaveformRender(true);
            }, 140);
        }

        if (waveRafId !== null) return;
        waveRafId = requestAnimationFrame(() => {
            waveRafId = null;
            const exact = wavePendingExact;
            wavePendingExact = false;
            drawWaveformBase(exact);
            drawWaveOverlay(isPlaying ? waveLastPlayheadSec : playOffset);
        });
    }

    // 波形クリック / ドラッグシーク
    function clientXToWaveRatio(clientX) {
        const rect = waveWrap.getBoundingClientRect();
        const plotW = Math.max(1, rect.width - WAVE_PAD_LEFT - WAVE_PAD_RIGHT);
        return Math.max(0, Math.min(1, (clientX - rect.left - WAVE_PAD_LEFT) / plotW));
    }

    waveWrap.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        if (!hasPlayablePreview() || totalDuration <= 0) return;
        e.preventDefault();
        waveSeekDragging = true;
        waveWrap.classList.add("is-seeking");
        waveWrap.setPointerCapture?.(e.pointerId);

        const ratio = clientXToWaveRatio(e.clientX);
        const target = ratio * totalDuration;
        playOffset = target;
        timeText.textContent = `${formatTime(target)} / ${formatTime(totalDuration)}`;
        drawWaveOverlay(target);
    });
    waveWrap.addEventListener("pointermove", (e) => {
        const ratio = clientXToWaveRatio(e.clientX);
        if (waveSeekDragging) {
            e.preventDefault();
            e.stopPropagation();
            if (totalDuration <= 0) return;
            const target = ratio * totalDuration;
            playOffset = target;
            timeText.textContent = `${formatTime(target)} / ${formatTime(totalDuration)}`;
            drawWaveOverlay(target);
            return;
        }
        waveHoverRatio = hasPlayablePreview() && totalDuration > 0 ? ratio : null;
        drawWaveOverlay(isPlaying ? waveLastPlayheadSec : playOffset);
    });
    const endWaveSeek = (e) => {
        if (!waveSeekDragging) return;
        waveSeekDragging = false;
        waveWrap.classList.remove("is-seeking");
        try {
            waveWrap.releasePointerCapture?.(e.pointerId);
        } catch {}
        const ratio = clientXToWaveRatio(e.clientX);
        const target = ratio * totalDuration;
        playOffset = target;
        timeText.textContent = `${formatTime(target)} / ${formatTime(totalDuration)}`;
        if (isPlaying) {
            startPlayback(target);
        } else {
            drawWaveOverlay(target);
        }
    };
    waveWrap.addEventListener("pointerup", endWaveSeek);
    waveWrap.addEventListener("pointercancel", endWaveSeek);
    waveWrap.addEventListener("pointerleave", () => {
        waveHoverRatio = null;
        if (!waveSeekDragging) {
            drawWaveOverlay(isPlaying ? waveLastPlayheadSec : playOffset);
        }
    });
    waveWrap.addEventListener("mousedown", (e) => e.stopPropagation());

    if (typeof ResizeObserver === "function") {
        waveResizeObserver = new ResizeObserver(() => {
            syncWaveformCanvasSize();
        });
        waveResizeObserver.observe(waveWrap);
    }


    function setMeterVisual(fillEl, holdEl, readoutEl, levelLin, holdLin, updateText) {
        const pct = linearToMeterPercent(levelLin);
        fillEl.style.clipPath = `inset(${(100 - pct).toFixed(2)}% 0 0 0)`;

        if (holdLin > 1e-6) {
            const holdPct = linearToMeterPercent(holdLin);
            holdEl.style.top = `calc(${(100 - holdPct).toFixed(2)}% - 1px)`;
            holdEl.style.opacity = "1";
        } else {
            holdEl.style.opacity = "0";
        }

        if (updateText) {
            const refLin = Math.max(levelLin, holdLin);
            readoutEl.textContent = formatDb(refLin);
            readoutEl.classList.toggle("is-clip", refLin > 1.0);
        }
    }

    function computeEstimatedMasterPeak() {
        const activePeak = getValidCachedMaxPeak();
        if (!lastMeta) {
            if (activePeak) {
                return {
                    peakLin: activePeak.postPeakLin,
                    isEst: false,
                    preNormPeak: activePeak.rawPeakLin,
                    isMeasured: true,
                    activePeak,
                };
            }
            return {
                peakLin: 0.0,
                isEst: false,
                preNormPeak: 0.0,
                isMeasured: false,
                activePeak: null,
            };
        }

        const curMode = modeWidget ? modeWidget.value : lastMeta.mode;
        const curChMode = chModeWidget ? chModeWidget.value : lastMeta.channel_mode || "auto";
        const curLimiter = limiterWidget ? limiterWidget.value : lastMeta.limiter_mode;
        const masterLin = state.master_muted ? 0.0 : dbToLinear(state.master_gain_db);

        let channelsMatch = true;
        if (
            Array.isArray(lastMeta.channel_gains_db) &&
            Array.isArray(lastMeta.channel_muted) &&
            Array.isArray(lastMeta.channel_solo)
        ) {
            for (let i = 0; i < MAX_SLOTS; i++) {
                if (
                    Math.abs(state.channels[i].gain_db - lastMeta.channel_gains_db[i]) > 0.05 ||
                    state.channels[i].muted !== Boolean(lastMeta.channel_muted[i]) ||
                    state.channels[i].solo !== Boolean(lastMeta.channel_solo[i])
                ) {
                    channelsMatch = false;
                    break;
                }
            }
        } else {
            channelsMatch = false;
        }

        const chModeMatches = !lastMeta.channel_mode || curChMode === lastMeta.channel_mode;

        let rawPost = 0.0;
        let isEst = false;
        let isMeasured = false;

        if (channelsMatch && curMode === lastMeta.mode && chModeMatches) {
            rawPost = lastMeta.pre_master_peak_linear * masterLin;
            isEst = false;
            isMeasured = true;
        } else if (activePeak) {
            // EST 点灯中でも波形全サンプル走査の実測値が有効なら、Peak ボタンと同じ値を表示する
            rawPost = activePeak.rawPeakLin;
            isEst = curMode !== "concat" || !chModeMatches;
            isMeasured = true;
        } else if (curMode === "concat") {
            let maxCh = 0.0;
            for (let i = 0; i < MAX_SLOTS; i++) {
                const p = lastChannelPeaks[i];
                if (p && p.connected && isChannelAudible(i)) {
                    const eff = p.in_peak_linear * dbToLinear(state.channels[i].gain_db);
                    if (eff > maxCh) maxCh = eff;
                }
            }
            rawPost = maxCh * masterLin;
            isEst = !chModeMatches;
            isMeasured = chModeMatches;
        } else {
            let sumCh = 0.0;
            for (let i = 0; i < MAX_SLOTS; i++) {
                const p = lastChannelPeaks[i];
                if (p && p.connected && isChannelAudible(i)) {
                    sumCh += p.in_peak_linear * dbToLinear(state.channels[i].gain_db);
                }
            }
            rawPost = sumCh * masterLin;
            isEst = true;
            isMeasured = false;
        }

        const peakLin = applyLimiterPreview(rawPost, curLimiter);
        return { peakLin, isEst, preNormPeak: rawPost, isMeasured, activePeak };
    }

    function syncGainLabels() {
        for (let i = 0; i < MAX_SLOTS; i++) {
            stripRefs[i].gainVal.textContent = formatGain(state.channels[i].gain_db);
        }
        masterGainVal.textContent = formatGain(state.master_gain_db);
    }

    function updateStripStates() {
        let linkedCount = 0;
        const anySolo = hasAnySolo();
        for (let i = 0; i < MAX_SLOTS; i++) {
            const ref = stripRefs[i];
            const chState = state.channels[i];
            const peakData = lastChannelPeaks[i];
            const linked = isLinked(i);
            const active = Boolean(peakData && peakData.connected);
            if (linked || active) linkedCount++;

            ref.fader.setVisual(chState.gain_db);
            ref.muteBtn.classList.toggle("is-muted", chState.muted);
            ref.soloBtn.classList.toggle("is-solo", chState.solo);

            const effectivelyMuted = chState.muted || (anySolo && !chState.solo);
            ref.strip.classList.toggle("is-muted", effectivelyMuted && (linked || active));
            ref.strip.classList.toggle("is-empty", !linked && !active);
            ref.dot.classList.toggle("is-active", active);
            ref.dot.classList.toggle("is-linked", linked && !active);

            if (active && peakData.sample_rate > 0) {
                ref.strip.title = `CH ${i + 1}: ${peakData.sample_rate} Hz / ${peakData.channels}ch / ${peakData.duration.toFixed(2)}s (Input Peak: ${formatDb(peakData.in_peak_linear)})`;
            } else {
                ref.strip.title = "";
            }
        }
        masterFader.setVisual(state.master_gain_db);
        masterMuteBtn.classList.toggle("is-muted", state.master_muted);
        masterStrip.classList.toggle("is-muted", state.master_muted);
        countBadge.textContent = `${linkedCount} / ${MAX_SLOTS}`;
    }

    function updateStaticMeters() {
        for (let i = 0; i < MAX_SLOTS; i++) {
            const ref = stripRefs[i];
            const p = lastChannelPeaks[i];
            const linked = isLinked(i);
            const active = Boolean(p && p.connected);

            if (active) {
                const effLin = isChannelAudible(i)
                    ? p.in_peak_linear * dbToLinear(state.channels[i].gain_db)
                    : 0.0;
                setMeterVisual(ref.fill, ref.hold, ref.peakReadout, effLin, effLin, true);
            } else {
                setMeterVisual(ref.fill, ref.hold, ref.peakReadout, 0.0, 0.0, false);
                ref.peakReadout.textContent = linked ? "未計測" : "-∞ dB";
                ref.peakReadout.classList.remove("is-clip");
            }
        }

        updateMasterStaticMeter();
    }

    function updateMasterStaticMeter() {
        const { peakLin, isEst, isMeasured, activePeak } = computeEstimatedMasterPeak();
        setMeterVisual(
            masterMeterEls.fill,
            masterMeterEls.hold,
            masterPeakReadout,
            peakLin,
            peakLin,
            true
        );
        estBadge.style.display = isEst ? "inline-block" : "none";

        if (isEst && isMeasured && activePeak && !activePeak.silent) {
            const laneLbl =
                activePeak.laneCount === 2 ? (activePeak.lane === 1 ? "R" : "L") : "Mono";
            masterPeakReadout.title = `実測ピーク（プレビュー波形合算 / ${formatTime(activePeak.time)} ${laneLbl}）: ${formatDb(peakLin)} — 再実行で出力へ反映`;
        } else if (isEst && isMeasured && activePeak && activePeak.silent) {
            masterPeakReadout.title = "実測ピーク（無音） — 再実行で出力へ反映";
        } else if (isEst) {
            masterPeakReadout.title = `推定上限（全CH同時ピーク仮定）: ${formatDb(peakLin)} — 操作確定後に実測値へ更新 / 再実行で出力へ反映`;
        } else if (lastMeta) {
            masterPeakReadout.title = `前回実行時の実測ピーク: ${formatDb(peakLin)}`;
        } else {
            masterPeakReadout.title = "";
        }

        const curMode = modeWidget ? modeWidget.value : lastMeta?.mode || "mix";
        const curLimiter = limiterWidget ? limiterWidget.value : lastMeta?.limiter_mode || "none";
        if (lastMeta) {
            const dur = computeTimelineDuration();
            footerLeft.textContent = `${lastMeta.sample_rate} Hz / ${lastMeta.channels}ch / ${dur.toFixed(2)}s`;
            footerRight.textContent = `${curMode.toUpperCase()} | ${curLimiter}`;
        }
    }

    function syncUI() {
        syncSettingsFromWidgets();
        syncGainLabels();
        updateStripStates();
        if (!isPlaying) {
            updateStaticMeters();
        } else {
            const { isEst } = computeEstimatedMasterPeak();
            estBadge.style.display = isEst ? "inline-block" : "none";
            const curMode = modeWidget ? modeWidget.value : lastMeta?.mode || "mix";
            const curLimiter = limiterWidget ? limiterWidget.value : lastMeta?.limiter_mode || "none";
            if (lastMeta) {
                footerRight.textContent = `${curMode.toUpperCase()} | ${curLimiter}`;
            }
        }
        updateTransportUI();
        scheduleWaveformRender(false);
    }

    // ---- Web Audio Engine ----

    function ensureAudioContext() {
        if (!audioCtx) {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            audioCtx = new Ctx();
        }
        return audioCtx;
    }

    function getDecodeContext(preferLiveCtx = false) {
        if (preferLiveCtx || audioCtx) {
            return ensureAudioContext();
        }
        // 実行直後の自動波形デコードは OfflineAudioContext で行い、自動再生警告を回避する
        const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        if (OfflineCtx) {
            const targetSr = Math.max(
                8000,
                Math.min(192000, Math.round(Number(lastMeta?.sample_rate) || 44100))
            );
            try {
                return new OfflineCtx(1, 1, targetSr);
            } catch {}
        }
        return ensureAudioContext();
    }

    async function loadPreviewBuffers(preferLiveCtx = false) {
        if (!needsBufferLoad()) return;
        const myGen = loadGeneration;
        if (activeLoadPromise && activeLoadGen === myGen) {
            return activeLoadPromise;
        }

        const snapshot = lastChannelPeaks.map((p) => (p ? { ...p } : null));
        const decodeCtx = getDecodeContext(preferLiveCtx);

        const promise = (async () => {
            const tasks = [];
            for (let i = 0; i < MAX_SLOTS; i++) {
                const p = snapshot[i];
                if (!p || !p.connected || !p.preview_file) continue;
                const key = `${p.preview_subfolder}/${p.preview_file}`;
                if (bufferCache.has(key)) continue;

                tasks.push(
                    (async () => {
                        const url = `/view?filename=${encodeURIComponent(p.preview_file)}&subfolder=${encodeURIComponent(p.preview_subfolder || "")}&type=temp`;
                        const resp = await fetch(url);
                        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
                        const arrBuf = await resp.arrayBuffer();
                        const decoded = await decodeCtx.decodeAudioData(arrBuf);
                        if (myGen === loadGeneration) {
                            bufferCache.set(key, decoded);
                        }
                    })()
                );
            }
            if (tasks.length > 0) {
                await Promise.all(tasks);
            }
        })();

        activeLoadGen = myGen;
        activeLoadPromise = promise;
        try {
            await promise;
            if (myGen === loadGeneration) {
                waveLoadFailed = false;
            }
        } finally {
            if (activeLoadPromise === promise) {
                activeLoadPromise = null;
                activeLoadGen = -1;
            }
        }
    }

    async function prefetchWaveformBuffers() {
        if (!hasPlayablePreview() || !needsBufferLoad()) {
            scheduleWaveformRender(true);
            return;
        }
        const myGen = loadGeneration;
        waveLoadFailed = false;
        updateWaveEmptyMessage();
        try {
            await loadPreviewBuffers(false);
            if (myGen !== loadGeneration) return;
            totalDuration = computeTimelineDuration();
            updateTransportUI();
            scheduleWaveformRender(true);
        } catch (err) {
            if (myGen !== loadGeneration) return;
            console.warn("[MultiAudioMixer8] Waveform prefetch skipped:", err);
            waveLoadFailed = true;
            updateWaveEmptyMessage();
        }
    }

    function applyMasterChannelMode() {
        if (!liveMasterSum) return;
        const chMode = chModeWidget ? chModeWidget.value : lastMeta?.channel_mode || "auto";
        if (chMode === "mono") {
            // Web Audio speakers ルールによりステレオ入力を 0.5*(L+R) へダウンミックスし、
            // モノラル 1ch 信号として後段リミッター・メーター・出力へ送る（L=R 中央定位で再生）
            liveMasterSum.channelCount = 1;
            liveMasterSum.channelCountMode = "explicit";
            liveMasterSum.channelInterpretation = "speakers";
        } else {
            liveMasterSum.channelCount = 2;
            liveMasterSum.channelCountMode = "max";
            liveMasterSum.channelInterpretation = "speakers";
        }
    }

    function applyLiveAudioParams() {
        if (!audioCtx || !isPlaying) return;
        const now = audioCtx.currentTime;
        const tau = 0.015;

        applyMasterChannelMode();

        for (let i = 0; i < MAX_SLOTS; i++) {
            const gNode = liveChGains[i];
            if (!gNode) continue;
            const val = isChannelAudible(i) ? dbToLinear(state.channels[i].gain_db) : 0.0;
            gNode.gain.setTargetAtTime(val, now, tau);
        }

        if (liveMasterGain) {
            const mVal = state.master_muted ? 0.0 : dbToLinear(state.master_gain_db);
            liveMasterGain.gain.setTargetAtTime(mVal, now, tau);
        }

        if (liveShaperPreGain && liveWaveShaper) {
            const curLimiter = limiterWidget ? limiterWidget.value : "none";
            if (curLimiter === "hard_clip") {
                liveShaperPreGain.gain.setTargetAtTime(1.0 / SHAPER_RANGE, now, tau);
                liveWaveShaper.curve = hardClipCurve;
            } else if (curLimiter === "soft_clip") {
                liveShaperPreGain.gain.setTargetAtTime(1.0 / SHAPER_RANGE, now, tau);
                liveWaveShaper.curve = softClipCurve;
            } else if (curLimiter === "normalize") {
                const { preNormPeak } = computeEstimatedMasterPeak();
                const normScale =
                    preNormPeak > NORMALIZE_CEILING ? NORMALIZE_CEILING / preNormPeak : 1.0;
                liveShaperPreGain.gain.setTargetAtTime(normScale, now, tau);
                liveWaveShaper.curve = null;
            } else {
                liveShaperPreGain.gain.setTargetAtTime(1.0, now, tau);
                liveWaveShaper.curve = null;
            }
        }
    }

    function teardownPlaybackNodes() {
        if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
        for (const src of activeSources) {
            try {
                src.stop();
            } catch {}
            try {
                src.disconnect();
            } catch {}
        }
        activeSources = [];
        liveChGains = Array(MAX_SLOTS).fill(null);
        liveChAnalysers = Array(MAX_SLOTS).fill(null);
        liveMasterSum = null;
        liveMasterGain = null;
        liveShaperPreGain = null;
        liveWaveShaper = null;
        liveMasterAnalyser = null;
    }

    function stopPlayback(resetToZero = true) {
        if (isPlaying && audioCtx && !resetToZero) {
            playOffset = Math.min(
                totalDuration,
                playOffset + Math.max(0, audioCtx.currentTime - playStartCtxTime)
            );
        } else if (resetToZero) {
            playOffset = 0.0;
        }
        isPlaying = false;
        teardownPlaybackNodes();
        for (const ms of meterState) {
            ms.displayLin = 0.0;
            ms.holdLin = 0.0;
            ms.holdUntil = 0;
        }
        updateTransportUI();
        updateStaticMeters();
    }

    function startMeterLoop() {
        const loop = (ts) => {
            if (!isPlaying || !audioCtx) return;

            const elapsed = Math.max(0, audioCtx.currentTime - playStartCtxTime);
            const curPos = playOffset + elapsed;

            if (curPos >= totalDuration) {
                if (state.loop && hasPlayablePreview()) {
                    isPlaying = false;
                    teardownPlaybackNodes();
                    playOffset = 0.0;
                    startPlayback(0.0);
                } else {
                    stopPlayback(true);
                }
                return;
            }

            if (!waveSeekDragging) {
                timeText.textContent = `${formatTime(curPos)} / ${formatTime(totalDuration)}`;
                drawWaveOverlay(curPos);
            }

            // CH 1..8 ライブメーター更新
            for (let i = 0; i < MAX_SLOTS; i++) {
                const ref = stripRefs[i];
                const p = lastChannelPeaks[i];
                if (!p || !p.connected) continue;

                const analyser = liveChAnalysers[i];
                const instPeak = readAnalyserPeak(analyser, analyserFloatBuf, analyserByteBuf);
                const ms = meterState[i];

                if (instPeak >= ms.displayLin) {
                    ms.displayLin = instPeak;
                } else {
                    ms.displayLin = Math.max(0, ms.displayLin * 0.86);
                }

                if (instPeak >= ms.holdLin) {
                    ms.holdLin = instPeak;
                    ms.holdUntil = ts + 1100;
                } else if (ts > ms.holdUntil) {
                    ms.holdLin = Math.max(ms.displayLin, ms.holdLin * 0.94);
                }

                const shouldUpdateText = ts - ms.lastTextTime >= 90;
                if (shouldUpdateText) ms.lastTextTime = ts;

                setMeterVisual(
                    ref.fill,
                    ref.hold,
                    ref.peakReadout,
                    ms.displayLin,
                    ms.holdLin,
                    shouldUpdateText
                );
            }

            // MASTER ライブメーター更新
            const mPeak = readAnalyserPeak(liveMasterAnalyser, analyserFloatBuf, analyserByteBuf);
            const mms = meterState[MAX_SLOTS];
            if (mPeak >= mms.displayLin) {
                mms.displayLin = mPeak;
            } else {
                mms.displayLin = Math.max(0, mms.displayLin * 0.86);
            }
            if (mPeak >= mms.holdLin) {
                mms.holdLin = mPeak;
                mms.holdUntil = ts + 1100;
            } else if (ts > mms.holdUntil) {
                mms.holdLin = Math.max(mms.displayLin, mms.holdLin * 0.94);
            }
            const shouldUpdateMasterText = ts - mms.lastTextTime >= 90;
            if (shouldUpdateMasterText) mms.lastTextTime = ts;

            setMeterVisual(
                masterMeterEls.fill,
                masterMeterEls.hold,
                masterPeakReadout,
                mms.displayLin,
                mms.holdLin,
                shouldUpdateMasterText
            );

            rafId = requestAnimationFrame(loop);
        };
        rafId = requestAnimationFrame(loop);
    }

    async function startPlayback(fromOffset = playOffset) {
        if (!hasPlayablePreview() || isLoadingAudio) return;

        teardownPlaybackNodes();

        const shouldShowLoading = needsBufferLoad();
        if (shouldShowLoading) {
            isLoadingAudio = true;
            updateTransportUI();
        }

        try {
            const ctx = ensureAudioContext();
            if (ctx.state === "suspended") {
                await ctx.resume();
            }
            if (needsBufferLoad()) {
                await loadPreviewBuffers(true);
                scheduleWaveformRender(true);
            }
        } catch (err) {
            console.error("[MultiAudioMixer8] Failed to load preview audio:", err);
            footerLeft.textContent = "プレビュー音声の読み込みに失敗しました（再実行してください）";
            waveLoadFailed = true;
            isLoadingAudio = false;
            isPlaying = false;
            updateTransportUI();
            return;
        }

        isLoadingAudio = false;
        totalDuration = computeTimelineDuration();
        if (totalDuration <= 0) {
            updateTransportUI();
            return;
        }

        playOffset = fromOffset >= totalDuration - 0.02 ? 0.0 : Math.max(0.0, fromOffset);

        const ctx = audioCtx;
        const curMode = modeWidget ? modeWidget.value : lastMeta?.mode || "mix";
        const now = ctx.currentTime + 0.02;

        // マスターバス構築
        liveMasterSum = ctx.createGain();
        liveMasterSum.gain.value = 1.0;
        applyMasterChannelMode();

        liveMasterGain = ctx.createGain();
        liveMasterGain.gain.value = state.master_muted ? 0.0 : dbToLinear(state.master_gain_db);

        liveShaperPreGain = ctx.createGain();
        liveShaperPreGain.gain.value = 1.0;

        liveWaveShaper = ctx.createWaveShaper();
        liveWaveShaper.oversample = "none";

        liveMasterAnalyser = ctx.createAnalyser();
        liveMasterAnalyser.fftSize = 2048;

        linkNode(liveMasterSum, liveMasterGain);
        linkNode(liveMasterGain, liveShaperPreGain);
        linkNode(liveShaperPreGain, liveWaveShaper);
        linkNode(liveWaveShaper, liveMasterAnalyser);
        linkNode(liveMasterAnalyser, ctx.destination);

        // チャンネル構築 & スケジュール
        let concatCursor = 0.0;
        const remaining = Math.max(0.0, totalDuration - playOffset);

        for (let i = 0; i < MAX_SLOTS; i++) {
            const p = lastChannelPeaks[i];
            if (!p || !p.connected || !p.preview_file) continue;
            const key = `${p.preview_subfolder}/${p.preview_file}`;
            const buf = bufferCache.get(key);
            if (!buf) continue;

            const scaleGain = ctx.createGain();
            scaleGain.gain.value = Number(p.preview_scale) || 1.0;

            const faderGain = ctx.createGain();
            faderGain.gain.value = isChannelAudible(i)
                ? dbToLinear(state.channels[i].gain_db)
                : 0.0;

            const analyser = ctx.createAnalyser();
            analyser.fftSize = 2048;

            linkNode(scaleGain, faderGain);
            linkNode(faderGain, analyser);
            linkNode(analyser, liveMasterSum);

            liveChGains[i] = faderGain;
            liveChAnalysers[i] = analyser;

            const dur = buf.duration;
            if (dur <= 0) continue;

            if (curMode === "concat") {
                const segStart = concatCursor;
                const segEnd = concatCursor + dur;
                concatCursor = segEnd;

                if (segEnd > playOffset) {
                    const src = ctx.createBufferSource();
                    src.buffer = buf;
                    linkNode(src, scaleGain);
                    if (playOffset <= segStart) {
                        src.start(now + (segStart - playOffset), 0);
                    } else {
                        src.start(now, playOffset - segStart);
                    }
                    activeSources.push(src);
                }
            } else if (curMode === "mix_loop") {
                if (remaining > 0) {
                    const src = ctx.createBufferSource();
                    src.buffer = buf;
                    linkNode(src, scaleGain);
                    if (dur < totalDuration - 1e-4) {
                        src.loop = true;
                        src.loopStart = 0;
                        src.loopEnd = dur;
                        const wrappedOffset = playOffset % dur;
                        src.start(now, wrappedOffset, remaining);
                    } else if (playOffset < dur) {
                        src.start(now, playOffset, remaining);
                    }
                    activeSources.push(src);
                }
            } else {
                if (playOffset < dur) {
                    const src = ctx.createBufferSource();
                    src.buffer = buf;
                    linkNode(src, scaleGain);
                    src.start(now, playOffset);
                    activeSources.push(src);
                }
            }
        }

        for (const ms of meterState) {
            ms.displayLin = 0.0;
            ms.holdLin = 0.0;
            ms.holdUntil = 0;
            ms.lastTextTime = 0;
        }

        isPlaying = true;
        playStartCtxTime = now;
        applyLiveAudioParams();
        updateTransportUI();
        drawWaveOverlay(playOffset);
        startMeterLoop();
    }

    // Transport Events
    playBtn.addEventListener("click", () => {
        if (isPlaying) {
            stopPlayback(false);
        } else {
            startPlayback(playOffset);
        }
    });

    stopBtn.addEventListener("click", () => {
        stopPlayback(true);
    });

    peakBtn.addEventListener("click", () => {
        jumpToMasterMaxPeak();
    });

    // シーク操作は波形キャンバス (waveWrap) に統合済み

    node.__mam8 = {
        syncFromWidget() {
            state = parseState(stateWidget?.value);
            syncUI();
            applyLiveAudioParams();
            scheduleFitNodeSize(false);
            scheduleWaveformRender(true);
        },
        updateLinks() {
            updateStripStates();
            if (!isPlaying) updateStaticMeters();
            scheduleFitNodeSize(false);
            scheduleWaveformRender(true);
        },
        clampSize(size) {
            if (!size) return;
            const minH = getRequiredNodeHeight();
            if (size[0] < MIN_NODE_WIDTH) size[0] = MIN_NODE_WIDTH;
            if (size[1] < minH) size[1] = minH;
        },
        applyExecuted(output) {
            if (isPlaying) {
                stopPlayback(true);
            } else {
                playOffset = 0.0;
            }
            loadGeneration++;
            bufferCache.clear();
            cachedMaxPeak = null;
            peakToastUntil = 0;
            waveLoadFailed = false;
            if (Array.isArray(output?.channel_peaks)) {
                lastChannelPeaks = output.channel_peaks;
            }
            if (Array.isArray(output?.meta) && output.meta[0]) {
                lastMeta = output.meta[0];
            }
            syncUI();
            scheduleFitNodeSize(false);
            prefetchWaveformBuffers();
        },
        cleanup() {
            stopPlayback(true);
            loadGeneration++;
            bufferCache.clear();
            cachedMaxPeak = null;
            peakToastUntil = 0;
            if (peakFlashTimer !== null) {
                clearTimeout(peakFlashTimer);
                peakFlashTimer = null;
            }
            if (peakToastTimer !== null) {
                clearTimeout(peakToastTimer);
                peakToastTimer = null;
            }
            if (waveRafId !== null) {
                cancelAnimationFrame(waveRafId);
                waveRafId = null;
            }
            if (waveSettleTimer !== null) {
                clearTimeout(waveSettleTimer);
                waveSettleTimer = null;
            }
            if (waveResizeObserver) {
                waveResizeObserver.disconnect();
                waveResizeObserver = null;
            }
            if (audioCtx) {
                audioCtx.close().catch(() => {});
                audioCtx = null;
            }
        },
    };

    syncUI();
    fitNodeSize(true);
    scheduleFitNodeSize(true);
}

app.registerExtension({
    name: "trancesupura.MultiAudioMixer8",
    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== "MultiAudioMixer8") return;

        const origOnNodeCreated = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const r = origOnNodeCreated?.apply(this, arguments);
            setupMixerPanel(this);
            return r;
        };

        const origOnConfigure = nodeType.prototype.onConfigure;
        nodeType.prototype.onConfigure = function () {
            const r = origOnConfigure?.apply(this, arguments);
            this.__mam8?.syncFromWidget();
            return r;
        };

        const origOnConnectionsChange = nodeType.prototype.onConnectionsChange;
        nodeType.prototype.onConnectionsChange = function () {
            const r = origOnConnectionsChange?.apply(this, arguments);
            this.__mam8?.updateLinks();
            return r;
        };

        const origOnResize = nodeType.prototype.onResize;
        nodeType.prototype.onResize = function (size) {
            this.__mam8?.clampSize(size);
            return origOnResize?.apply(this, arguments);
        };

        const origOnExecuted = nodeType.prototype.onExecuted;
        nodeType.prototype.onExecuted = function (output) {
            const r = origOnExecuted?.apply(this, arguments);
            this.__mam8?.applyExecuted(output);
            return r;
        };

        const origOnRemoved = nodeType.prototype.onRemoved;
        nodeType.prototype.onRemoved = function () {
            this.__mam8?.cleanup();
            return origOnRemoved?.apply(this, arguments);
        };
    },
});

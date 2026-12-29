import { app } from "../../scripts/app.js";

const MAX_SLOTS = 8;
const MIN_GAIN_DB = -60.0;
const MAX_GAIN_DB = 12.0;
const METER_MIN_DB = -60.0;
const METER_MAX_DB = 6.0;
const NORMALIZE_CEILING = Math.pow(10, -0.1 / 20);
const SHAPER_RANGE = 8.0; // WaveShaperNode で +18 dB までクリップ/tanh を再現
const STYLE_ID = "multi-audio-mixer-8-console-styles-v7";
const MIN_NODE_WIDTH = 740;
const WIDGETS_START_Y = 28; // audio_1 / audio 出力ピン行 (y=0..20) を完全に空ける
const DEFAULT_WIDGET_HEIGHT = 505;
const MIN_NODE_HEIGHT_FALLBACK = 545;

const FADER_TICKS = [6, 0, -5, -10, -15, -20, -30, -40, -50, -60];

function injectStyles() {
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
            gap: 5px;
            flex: 1;
            min-width: 180px;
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
        .mam8-seek {
            -webkit-appearance: none;
            appearance: none;
            flex: 1;
            min-width: 60px;
            height: 5px;
            border-radius: 999px;
            background: #2c3442;
            outline: none;
            cursor: pointer;
            margin: 0;
        }
        .mam8-seek::-webkit-slider-thumb {
            -webkit-appearance: none;
            appearance: none;
            width: 11px;
            height: 11px;
            border-radius: 50%;
            background: #60a5fa;
            border: 1px solid #dbeafe;
            cursor: pointer;
        }
        .mam8-seek:disabled {
            opacity: 0.4;
            cursor: not-allowed;
        }
        .mam8-time {
            font-size: 10px;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
            font-variant-numeric: tabular-nums;
            color: #cbd5e1;
            white-space: nowrap;
            flex-shrink: 0;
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

function createVerticalFader(initialDb, onChange) {
    const wrap = document.createElement("div");
    wrap.className = "mam8-fader-wrap";
    wrap.title = "ドラッグで音量調整 / ダブルクリックで 0.0 dB にリセット";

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

    function setVisual(db) {
        const pct = gainDbToTopPercent(db);
        thumb.style.top = `calc(12px + (100% - 24px) * ${(pct / 100).toFixed(4)})`;
    }

    function updateFromClientY(clientY) {
        const rect = slot.getBoundingClientRect();
        if (rect.height <= 0) return;
        const ratio = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
        const db = MAX_GAIN_DB - ratio * (MAX_GAIN_DB - MIN_GAIN_DB);
        const clamped = clampGainDb(db);
        setVisual(clamped);
        onChange(clamped);
    }

    let dragging = false;
    wrap.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        dragging = true;
        wrap.setPointerCapture?.(e.pointerId);
        updateFromClientY(e.clientY);
    });
    wrap.addEventListener("pointermove", (e) => {
        if (!dragging) return;
        e.preventDefault();
        e.stopPropagation();
        updateFromClientY(e.clientY);
    });
    const endDrag = (e) => {
        if (!dragging) return;
        dragging = false;
        try {
            wrap.releasePointerCapture?.(e.pointerId);
        } catch {}
    };
    wrap.addEventListener("pointerup", endDrag);
    wrap.addEventListener("pointercancel", endDrag);
    wrap.addEventListener("mousedown", (e) => e.stopPropagation());
    wrap.addEventListener("dblclick", (e) => {
        e.preventDefault();
        e.stopPropagation();
        setVisual(0.0);
        onChange(0.0);
    });

    setVisual(initialDb);
    return { wrap, setVisual };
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
    let isPlaying = false;
    let isLoadingAudio = false;
    let playOffset = 0.0;
    let playStartCtxTime = 0.0;
    let totalDuration = 0.0;
    let activeSources = [];
    let liveChGains = Array(MAX_SLOTS).fill(null);
    let liveChAnalysers = Array(MAX_SLOTS).fill(null);
    let liveMasterGain = null;
    let liveShaperPreGain = null;
    let liveWaveShaper = null;
    let liveMasterAnalyser = null;
    let rafId = null;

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
        }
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

    const seekSlider = document.createElement("input");
    seekSlider.type = "range";
    seekSlider.className = "mam8-seek";
    seekSlider.min = "0";
    seekSlider.max = "1";
    seekSlider.step = "0.01";
    seekSlider.value = "0";
    seekSlider.disabled = true;
    stopNodeDrag(seekSlider);

    const timeText = document.createElement("span");
    timeText.className = "mam8-time";
    timeText.textContent = "00:00.0 / 00:00.0";

    transport.append(playBtn, stopBtn, loopBtn, seekSlider, timeText);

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
    });

    topbar.append(titleWrap, transport, resetBtn);
    root.appendChild(topbar);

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
        const fader = createVerticalFader(state.channels[i].gain_db, (newDb) => {
            state.channels[i].gain_db = newDb;
            saveState();
            syncGainLabels();
            applyLiveAudioParams();
            if (!isPlaying) {
                updateStaticMeters();
            }
        });
        bay.append(meterEls.vmeter, fader.wrap);

        const gainVal = document.createElement("div");
        gainVal.className = "mam8-gain-val";
        gainVal.textContent = "0.0 dB";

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
    const masterFader = createVerticalFader(state.master_gain_db, (newDb) => {
        state.master_gain_db = newDb;
        saveState();
        syncGainLabels();
        applyLiveAudioParams();
        if (!isPlaying) {
            updateStaticMeters();
        }
    });
    masterBay.append(masterMeterEls.vmeter, masterFader.wrap);

    const masterGainVal = document.createElement("div");
    masterGainVal.className = "mam8-gain-val";
    masterGainVal.textContent = "0.0 dB";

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

    function updateTransportUI() {
        const playable = hasPlayablePreview();
        totalDuration = computeTimelineDuration();
        playBtn.disabled = !playable || isLoadingAudio;
        stopBtn.disabled = !playable;
        seekSlider.disabled = !playable || totalDuration <= 0;
        seekSlider.max = String(Math.max(0.01, totalDuration));
        loopBtn.classList.toggle("is-active", Boolean(state.loop));
        loopBtn.setAttribute("aria-pressed", String(Boolean(state.loop)));
        loopBtn.title = state.loop ? "リピート再生: ON" : "リピート再生: OFF";

        if (!isPlaying) {
            playOffset = Math.min(playOffset, totalDuration);
            seekSlider.value = String(playOffset);
            timeText.textContent = `${formatTime(playOffset)} / ${formatTime(totalDuration)}`;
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
        if (!lastMeta) return { peakLin: 0.0, isEst: false, preNormPeak: 0.0 };

        const curMode = modeWidget ? modeWidget.value : lastMeta.mode;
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

        let rawPost = 0.0;
        let isEst = false;

        if (channelsMatch && curMode === lastMeta.mode) {
            rawPost = lastMeta.pre_master_peak_linear * masterLin;
            isEst = false;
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
            isEst = false;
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
        }

        const peakLin = applyLimiterPreview(rawPost, curLimiter);
        return { peakLin, isEst, preNormPeak: rawPost };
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

        const { peakLin, isEst } = computeEstimatedMasterPeak();
        setMeterVisual(
            masterMeterEls.fill,
            masterMeterEls.hold,
            masterPeakReadout,
            peakLin,
            peakLin,
            true
        );
        estBadge.style.display = isEst ? "inline-block" : "none";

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
    }

    // ---- Web Audio Engine ----

    function ensureAudioContext() {
        if (!audioCtx) {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            audioCtx = new Ctx();
        }
        return audioCtx;
    }

    async function loadPreviewBuffers() {
        const ctx = ensureAudioContext();
        const tasks = [];
        for (let i = 0; i < MAX_SLOTS; i++) {
            const p = lastChannelPeaks[i];
            if (!p || !p.connected || !p.preview_file) continue;
            const key = `${p.preview_subfolder}/${p.preview_file}`;
            if (bufferCache.has(key)) continue;

            tasks.push(
                (async () => {
                    const url = `/view?filename=${encodeURIComponent(p.preview_file)}&subfolder=${encodeURIComponent(p.preview_subfolder || "")}&type=temp`;
                    const resp = await fetch(url);
                    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
                    const arrBuf = await resp.arrayBuffer();
                    const decoded = await ctx.decodeAudioData(arrBuf);
                    bufferCache.set(key, decoded);
                })()
            );
        }
        if (tasks.length > 0) {
            await Promise.all(tasks);
        }
    }

    function applyLiveAudioParams() {
        if (!audioCtx || !isPlaying) return;
        const now = audioCtx.currentTime;
        const tau = 0.015;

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

            seekSlider.value = String(curPos);
            timeText.textContent = `${formatTime(curPos)} / ${formatTime(totalDuration)}`;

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
            if (shouldShowLoading) {
                await loadPreviewBuffers();
            }
        } catch (err) {
            console.error("[MultiAudioMixer8] Failed to load preview audio:", err);
            footerLeft.textContent = "プレビュー音声の読み込みに失敗しました（再実行してください）";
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
        const masterSum = ctx.createGain();
        masterSum.gain.value = 1.0;

        liveMasterGain = ctx.createGain();
        liveMasterGain.gain.value = state.master_muted ? 0.0 : dbToLinear(state.master_gain_db);

        liveShaperPreGain = ctx.createGain();
        liveShaperPreGain.gain.value = 1.0;

        liveWaveShaper = ctx.createWaveShaper();
        liveWaveShaper.oversample = "none";

        liveMasterAnalyser = ctx.createAnalyser();
        liveMasterAnalyser.fftSize = 2048;

        masterSum.connect(liveMasterGain);
        liveMasterGain.connect(liveShaperPreGain);
        liveShaperPreGain.connect(liveWaveShaper);
        liveWaveShaper.connect(liveMasterAnalyser);
        liveMasterAnalyser.connect(ctx.destination);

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

            scaleGain.connect(faderGain);
            faderGain.connect(analyser);
            analyser.connect(masterSum);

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
                    src.connect(scaleGain);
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
                    src.connect(scaleGain);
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
                    src.connect(scaleGain);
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

    let seekDragging = false;
    seekSlider.addEventListener("pointerdown", () => {
        seekDragging = true;
    });
    seekSlider.addEventListener("input", () => {
        const val = Number(seekSlider.value) || 0;
        timeText.textContent = `${formatTime(val)} / ${formatTime(totalDuration)}`;
        if (!isPlaying) {
            playOffset = val;
        }
    });
    const finishSeek = () => {
        if (!seekDragging) return;
        seekDragging = false;
        const target = Number(seekSlider.value) || 0;
        playOffset = target;
        if (isPlaying) {
            startPlayback(target);
        }
    };
    seekSlider.addEventListener("pointerup", finishSeek);
    seekSlider.addEventListener("change", () => {
        const target = Number(seekSlider.value) || 0;
        playOffset = target;
        if (isPlaying && !seekDragging) {
            startPlayback(target);
        }
    });

    node.__mam8 = {
        syncFromWidget() {
            state = parseState(stateWidget?.value);
            syncUI();
            applyLiveAudioParams();
            scheduleFitNodeSize(false);
        },
        updateLinks() {
            updateStripStates();
            if (!isPlaying) updateStaticMeters();
            scheduleFitNodeSize(false);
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
            bufferCache.clear();
            if (Array.isArray(output?.channel_peaks)) {
                lastChannelPeaks = output.channel_peaks;
            }
            if (Array.isArray(output?.meta) && output.meta[0]) {
                lastMeta = output.meta[0];
            }
            syncUI();
            scheduleFitNodeSize(false);
        },
        cleanup() {
            stopPlayback(true);
            bufferCache.clear();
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

import json
import math
import os
import re
import uuid
import wave

import folder_paths
import numpy as np
import torch
import torchaudio

MAX_SLOTS = 8
MIN_GAIN_DB = -60.0
MAX_GAIN_DB = 12.0
NORMALIZE_CEILING = 10.0 ** (-0.1 / 20.0)  # -0.1 dBFS (~0.98855)
PREVIEW_SUBFOLDER = "mam8_preview"


def _make_default_state():
    return {
        "channels": [
            {"gain_db": 0.0, "muted": False, "solo": False}
            for _ in range(MAX_SLOTS)
        ],
        "master_gain_db": 0.0,
        "master_muted": False,
    }


DEFAULT_STATE_JSON = json.dumps(_make_default_state())


def _clamp_gain_db(val, default=0.0):
    try:
        v = float(val)
    except (TypeError, ValueError):
        return default
    if not math.isfinite(v):
        return default
    return max(MIN_GAIN_DB, min(MAX_GAIN_DB, v))


def _db_to_linear(db):
    return 10.0 ** (float(db) / 20.0)


def _linear_to_db(linear):
    if linear is None or linear <= 1e-6 or not math.isfinite(linear):
        return None
    return round(20.0 * math.log10(float(linear)), 2)


def _parse_state(raw_json):
    default_state = _make_default_state()
    try:
        parsed = json.loads(raw_json) if raw_json else {}
        if not isinstance(parsed, dict):
            return default_state
    except Exception:
        return default_state

    raw_channels = parsed.get("channels", [])
    if not isinstance(raw_channels, list):
        raw_channels = []

    channels = []
    for i in range(MAX_SLOTS):
        ch = (
            raw_channels[i]
            if i < len(raw_channels) and isinstance(raw_channels[i], dict)
            else {}
        )
        channels.append(
            {
                "gain_db": _clamp_gain_db(ch.get("gain_db", 0.0)),
                "muted": bool(ch.get("muted", False)),
                "solo": bool(ch.get("solo", False)),
            }
        )

    return {
        "channels": channels,
        "master_gain_db": _clamp_gain_db(parsed.get("master_gain_db", 0.0)),
        "master_muted": bool(parsed.get("master_muted", False)),
    }


def _normalize_audio_tensor(audio_dict):
    if not isinstance(audio_dict, dict):
        return None, None
    waveform = audio_dict.get("waveform")
    sample_rate = audio_dict.get("sample_rate")
    if waveform is None or sample_rate is None:
        return None, None
    if not isinstance(waveform, torch.Tensor):
        return None, None

    wav = waveform.detach().to(device="cpu", dtype=torch.float32)
    if wav.ndim == 1:
        wav = wav.unsqueeze(0).unsqueeze(0)
    elif wav.ndim == 2:
        wav = wav.unsqueeze(0)
    elif wav.ndim != 3:
        return None, None

    if wav.shape[-1] == 0:
        return None, None

    sr = int(sample_rate)
    if sr <= 0:
        return None, None
    return wav, sr


def _measure_peak(waveform):
    if waveform is None or waveform.numel() == 0:
        return 0.0
    val = float(waveform.abs().max().item())
    return val if math.isfinite(val) else 0.0


def _resample_waveform(waveform, orig_sr, target_sr):
    if orig_sr == target_sr or waveform.shape[-1] == 0:
        return waveform
    try:
        return torchaudio.functional.resample(waveform, orig_sr, target_sr)
    except Exception:
        new_len = max(1, int(round(waveform.shape[-1] * target_sr / orig_sr)))
        return torch.nn.functional.interpolate(
            waveform, size=new_len, mode="linear", align_corners=False
        )


def _match_channels(waveform, target_channels):
    cur_ch = waveform.shape[1]
    if cur_ch == target_channels:
        return waveform
    if target_channels == 1:
        return waveform.mean(dim=1, keepdim=True)
    if cur_ch == 1:
        return waveform.repeat(1, target_channels, 1)
    if cur_ch > target_channels:
        return waveform[:, :target_channels, :]
    pad = torch.zeros(
        (waveform.shape[0], target_channels - cur_ch, waveform.shape[2]),
        dtype=waveform.dtype,
        device=waveform.device,
    )
    return torch.cat([waveform, pad], dim=1)


def _match_batch(waveform, target_batch):
    cur_b = waveform.shape[0]
    if cur_b == target_batch:
        return waveform
    if cur_b == 1:
        return waveform.expand(target_batch, -1, -1).contiguous()
    if cur_b > target_batch:
        return waveform[:target_batch]
    repeats = (target_batch + cur_b - 1) // cur_b
    return waveform.repeat(repeats, 1, 1)[:target_batch]


def _apply_limiter(waveform, limiter_mode):
    if limiter_mode == "hard_clip":
        return torch.clamp(waveform, -1.0, 1.0)
    if limiter_mode == "soft_clip":
        return torch.tanh(waveform)
    if limiter_mode == "normalize":
        peak = _measure_peak(waveform)
        if peak > NORMALIZE_CEILING:
            return waveform * (NORMALIZE_CEILING / peak)
        return waveform
    return waveform


def _make_silence(sample_rate=44100, channels=2, num_samples=1024):
    wav = torch.zeros((1, channels, num_samples), dtype=torch.float32)
    return {"waveform": wav, "sample_rate": int(sample_rate)}


def _sanitize_node_id(unique_id):
    raw = str(unique_id) if unique_id is not None else "0"
    cleaned = re.sub(r"[^a-zA-Z0-9_-]", "_", raw)
    return cleaned or "0"


def _cleanup_node_previews(preview_dir, safe_node_id):
    prefix = f"mam8_n{safe_node_id}_"
    try:
        for fname in os.listdir(preview_dir):
            if fname.startswith(prefix) and fname.endswith(".wav"):
                try:
                    os.remove(os.path.join(preview_dir, fname))
                except OSError:
                    pass
    except OSError:
        pass


def _write_preview_wav(waveform, sample_rate, preview_dir, safe_node_id, slot_idx, run_token):
    """プレビュー用 16-bit PCM WAV を書き出し、(filename, preview_scale) を返す。"""
    # バッチ先頭を使用し、ブラウザ互換のため最大 2ch に収める
    w = waveform[0]
    if w.shape[0] > 2:
        w = w[:2, :]
    n_channels = int(w.shape[0])

    # 0 dBFS 超えのヘッドルームを失わないようスケーリング係数を記録
    peak = _measure_peak(w)
    preview_scale = float(peak) if peak > 1.0 else 1.0
    if preview_scale > 1.0:
        w_scaled = w / preview_scale
    else:
        w_scaled = w

    arr = w_scaled.numpy()
    arr = np.nan_to_num(arr, nan=0.0, posinf=1.0, neginf=-1.0)
    arr = np.clip(arr, -1.0, 1.0)
    pcm16 = np.round(arr * 32767.0).astype("<i2")
    # (channels, samples) -> (samples, channels) インターリーブ配列
    interleaved = np.ascontiguousarray(pcm16.T)

    filename = f"mam8_n{safe_node_id}_ch{slot_idx + 1}_{run_token}.wav"
    filepath = os.path.join(preview_dir, filename)

    with wave.open(filepath, "wb") as wf:
        wf.setnchannels(n_channels)
        wf.setsampwidth(2)
        wf.setframerate(int(sample_rate))
        wf.writeframes(interleaved.tobytes())

    return filename, round(preview_scale, 6)


class MultiAudioMixer8:
    @classmethod
    def INPUT_TYPES(cls):
        optional = {}
        for i in range(1, MAX_SLOTS + 1):
            optional[f"audio_{i}"] = ("AUDIO",)

        return {
            "required": {
                "mode": (["mix", "mix_loop", "concat"], {"default": "mix"}),
                "output_sample_rate": (
                    "INT",
                    {"default": 0, "min": 0, "max": 192000, "step": 100},
                ),
                "channel_mode": (["auto", "stereo", "mono"], {"default": "auto"}),
                "limiter_mode": (
                    ["none", "hard_clip", "soft_clip", "normalize"],
                    {"default": "none"},
                ),
                "mixer_state_json": (
                    "STRING",
                    {"default": DEFAULT_STATE_JSON, "multiline": False},
                ),
            },
            "optional": optional,
            "hidden": {
                "unique_id": "UNIQUE_ID",
            },
        }

    RETURN_TYPES = ("AUDIO",)
    RETURN_NAMES = ("audio",)
    FUNCTION = "mix_audios"
    CATEGORY = "audio"
    OUTPUT_NODE = True

    def mix_audios(
        self,
        mode="mix",
        output_sample_rate=0,
        channel_mode="auto",
        limiter_mode="none",
        mixer_state_json=DEFAULT_STATE_JSON,
        audio_1=None,
        audio_2=None,
        audio_3=None,
        audio_4=None,
        audio_5=None,
        audio_6=None,
        audio_7=None,
        audio_8=None,
        unique_id=None,
    ):
        state = _parse_state(mixer_state_json)
        ch_states = state["channels"]
        master_gain_db = state["master_gain_db"]
        master_muted = state["master_muted"]
        master_gain_lin = 0.0 if master_muted else _db_to_linear(master_gain_db)

        raw_inputs = [
            audio_1,
            audio_2,
            audio_3,
            audio_4,
            audio_5,
            audio_6,
            audio_7,
            audio_8,
        ]

        # プレビュー出力ディレクトリ準備 & 同一ノードの古い一時ファイルを掃除
        temp_root = folder_paths.get_temp_directory()
        preview_dir = os.path.join(temp_root, PREVIEW_SUBFOLDER)
        os.makedirs(preview_dir, exist_ok=True)
        safe_node_id = _sanitize_node_id(unique_id)
        _cleanup_node_previews(preview_dir, safe_node_id)
        run_token = uuid.uuid4().hex[:8]

        # Solo 状態の確認（接続されているチャンネルの中で solo が立っているか）
        normalized_inputs = [_normalize_audio_tensor(raw) for raw in raw_inputs]
        any_solo = any(
            ch_states[i]["solo"] and normalized_inputs[i][0] is not None
            for i in range(MAX_SLOTS)
        )

        active_items = []
        channel_peaks = []

        for i, (wav, sr) in enumerate(normalized_inputs):
            ch_cfg = ch_states[i]
            gain_db = ch_cfg["gain_db"]
            muted = ch_cfg["muted"]
            solo = ch_cfg["solo"]
            is_audible = (not muted) and ((not any_solo) or solo)
            gain_lin = _db_to_linear(gain_db) if is_audible else 0.0

            if wav is None:
                channel_peaks.append(
                    {
                        "index": i,
                        "connected": False,
                        "in_peak_linear": 0.0,
                        "in_peak_db": None,
                        "gain_db": gain_db,
                        "muted": muted,
                        "solo": solo,
                        "sample_rate": 0,
                        "channels": 0,
                        "duration": 0.0,
                        "preview_file": "",
                        "preview_subfolder": PREVIEW_SUBFOLDER,
                        "preview_scale": 1.0,
                    }
                )
                continue

            in_peak = _measure_peak(wav)
            dur = wav.shape[-1] / sr if sr > 0 else 0.0

            preview_file = ""
            preview_scale = 1.0
            try:
                preview_file, preview_scale = _write_preview_wav(
                    wav, sr, preview_dir, safe_node_id, i, run_token
                )
            except Exception as e:
                print(f"[MultiAudioMixer8] Preview WAV write error (CH {i + 1}): {e}")

            channel_peaks.append(
                {
                    "index": i,
                    "connected": True,
                    "in_peak_linear": round(in_peak, 6),
                    "in_peak_db": _linear_to_db(in_peak),
                    "gain_db": gain_db,
                    "muted": muted,
                    "solo": solo,
                    "sample_rate": sr,
                    "channels": int(wav.shape[1]),
                    "duration": round(dur, 3),
                    "preview_file": preview_file,
                    "preview_subfolder": PREVIEW_SUBFOLDER,
                    "preview_scale": preview_scale,
                }
            )
            active_items.append(
                {
                    "index": i,
                    "waveform": wav,
                    "sample_rate": sr,
                    "gain_lin": gain_lin,
                }
            )

        if not active_items:
            fallback_sr = int(output_sample_rate) if int(output_sample_rate) > 0 else 44100
            fallback_ch = 1 if channel_mode == "mono" else 2
            empty_out = _make_silence(sample_rate=fallback_sr, channels=fallback_ch)
            meta = {
                "mode": mode,
                "limiter_mode": limiter_mode,
                "channel_mode": channel_mode,
                "connected_count": 0,
                "sample_rate": fallback_sr,
                "channels": fallback_ch,
                "duration": round(1024 / fallback_sr, 3),
                "master_gain_db": master_gain_db,
                "master_muted": master_muted,
                "pre_master_peak_linear": 0.0,
                "post_gain_peak_linear": 0.0,
                "final_peak_linear": 0.0,
                "final_peak_db": None,
                "clipped": False,
                "channel_gains_db": [c["gain_db"] for c in ch_states],
                "channel_muted": [c["muted"] for c in ch_states],
                "channel_solo": [c["solo"] for c in ch_states],
            }
            return {
                "ui": {"channel_peaks": channel_peaks, "meta": [meta]},
                "result": (empty_out,),
            }

        # 出力フォーマットの決定
        if int(output_sample_rate) > 0:
            target_sr = int(output_sample_rate)
        else:
            target_sr = max(item["sample_rate"] for item in active_items)

        if channel_mode == "mono":
            target_ch = 1
        elif channel_mode == "stereo":
            target_ch = 2
        else:
            target_ch = max(item["waveform"].shape[1] for item in active_items)

        target_batch = max(item["waveform"].shape[0] for item in active_items)

        prepared = []
        for item in active_items:
            w = item["waveform"]
            w = _resample_waveform(w, item["sample_rate"], target_sr)
            w = _match_channels(w, target_ch)
            w = _match_batch(w, target_batch)
            is_silent = item["gain_lin"] == 0.0
            if is_silent:
                w = torch.zeros_like(w)
            elif item["gain_lin"] != 1.0:
                w = w * item["gain_lin"]
            prepared.append((w, is_silent))

        if mode == "concat":
            combined = torch.cat([w for w, _ in prepared], dim=-1)
        elif mode == "mix_loop":
            max_len = max(w.shape[-1] for w, _ in prepared)
            combined = torch.zeros(
                (target_batch, target_ch, max_len), dtype=torch.float32
            )
            for w, is_silent in prepared:
                if is_silent:
                    continue
                cur_len = w.shape[-1]
                if cur_len <= 0:
                    continue
                if cur_len < max_len:
                    repeats = (max_len + cur_len - 1) // cur_len
                    combined += w.repeat(1, 1, repeats)[:, :, :max_len]
                else:
                    combined += w[:, :, :max_len]
        else:
            max_len = max(w.shape[-1] for w, _ in prepared)
            combined = torch.zeros(
                (target_batch, target_ch, max_len), dtype=torch.float32
            )
            for w, is_silent in prepared:
                if is_silent:
                    continue
                combined[:, :, : w.shape[-1]] += w

        pre_master_peak = _measure_peak(combined)
        post_gain = combined * master_gain_lin
        post_gain_peak = _measure_peak(post_gain)
        final_wav = _apply_limiter(post_gain, limiter_mode)
        final_peak = _measure_peak(final_wav)
        out_duration = final_wav.shape[-1] / target_sr if target_sr > 0 else 0.0

        meta = {
            "mode": mode,
            "limiter_mode": limiter_mode,
            "channel_mode": channel_mode,
            "connected_count": len(active_items),
            "sample_rate": int(target_sr),
            "channels": int(target_ch),
            "duration": round(out_duration, 3),
            "master_gain_db": master_gain_db,
            "master_muted": master_muted,
            "pre_master_peak_linear": round(pre_master_peak, 6),
            "post_gain_peak_linear": round(post_gain_peak, 6),
            "final_peak_linear": round(final_peak, 6),
            "final_peak_db": _linear_to_db(final_peak),
            "clipped": final_peak > 1.0,
            "channel_gains_db": [c["gain_db"] for c in ch_states],
            "channel_muted": [c["muted"] for c in ch_states],
            "channel_solo": [c["solo"] for c in ch_states],
        }

        return {
            "ui": {"channel_peaks": channel_peaks, "meta": [meta]},
            "result": ({"waveform": final_wav, "sample_rate": int(target_sr)},),
        }


NODE_CLASS_MAPPINGS = {
    "MultiAudioMixer8": MultiAudioMixer8,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "MultiAudioMixer8": "Multi Audio Mixer (8-Slot)",
}

WEB_DIRECTORY = "./web"

__all__ = ["NODE_CLASS_MAPPINGS", "NODE_DISPLAY_NAME_MAPPINGS", "WEB_DIRECTORY"]

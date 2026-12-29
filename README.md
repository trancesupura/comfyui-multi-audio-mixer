# ComfyUI Multi Audio Mixer (8-Slot)

[English](#english) | [日本語](#日本語)

---

<a id="english"></a>
## English

A DAW-console-style **8-channel + Master audio mixer** custom node for ComfyUI with vertical LED peak meters, metallic faders, mute/solo controls, and real-time browser auditioning powered by the Web Audio API.

<!-- Uncomment and replace with your own screenshot -->
<!-- ![Multi Audio Mixer (8-Slot) UI](assets/screenshot.png) -->

### Features

- **8-Slot Audio Mixing & Concatenation**: Combine up to 8 `AUDIO` inputs (`audio_1` – `audio_8`) with automatic sample-rate, channel-count, and batch-size alignment.
- **3 Combine Modes**:
  - `mix`: Aligns all tracks to the longest track by padding shorter tracks with silence.
  - `mix_loop`: Aligns all tracks to the longest track by looping shorter tracks from the beginning and trimming at the end of the longest track.
  - `concat`: Concatenates connected tracks sequentially.
- **DAW-Style Console UI**:
  - Vertical segmented LED peak meters with peak-hold bars, `0 dB` reference line, and clip indicators.
  - Metallic vertical faders (`+12.0 dB` to `-60.0 dB`) with a 10-step scale (`+6, 0, -5, -10, -15, -20, -30, -40, -50, -60 dB`). Double-click any fader to reset to `0.0 dB`.
  - Per-channel **Mute (`M`)** and **Solo (`S`)** buttons, **Master Mute (`M`)**, and **Reset 0 dB**.
  - Compact 2×2 parameter header layout.
- **Real-Time Audition & Live Peak Meters (Web Audio API)**:
  - Play / Pause (`▶` / `⏸`), Stop (`■`), Loop toggle, and seek bar right inside the node.
  - Adjust faders, Mute/Solo, and `limiter_mode` live while listening without re-running the workflow.
  - Supports `mix`, `mix_loop`, and `concat` playback in real time, preserving headroom above `0 dBFS` via preview scaling.
- **Output Limiter Options**: `none`, `hard_clip`, `soft_clip` (`tanh`), and `normalize` (`-0.1 dBFS` ceiling).

### Installation

#### Option 1: Git Clone (Manual)

```bash
cd ComfyUI/custom_nodes
git clone https://github.com/trance-supura/comfyui_multi_audio_mixer.git
```

Restart ComfyUI after installation. No extra Python packages beyond standard ComfyUI dependencies (`torch`, `torchaudio`, `numpy`) are required.

#### Option 2: ComfyUI Manager / Comfy Registry

Search for **Multi Audio Mixer (8-Slot)** (`comfyui_multi_audio_mixer`) in ComfyUI Manager and install it, then restart ComfyUI.

### Quick Workflow

1. Add **Multi Audio Mixer (8-Slot)** (`audio` category) to your workflow.
2. Connect 1 to 8 `AUDIO` sources to `audio_1` – `audio_8` (works seamlessly with **Multi Audio Loader (8-Slot)** with `empty_slot_mode = none`).
3. **Run the workflow once** to measure input peaks and generate temporary preview audio in ComfyUI's `temp/mam8_preview/` folder.
4. Click `▶` on the node to audition the mix in real time while adjusting faders, `M` / `S`, and `limiter_mode`.
   - When channel settings change after the last execution in `mix` / `mix_loop` mode, an **`EST`** badge appears to indicate the static master peak is estimated and changes have not yet been committed to downstream nodes.
5. **Run the workflow once more** after finalizing the balance to output the rendered `audio` to downstream nodes (`EST` clears).

### Node Reference

#### Inputs

| Input | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `audio_1` – `audio_8` | `AUDIO` (Optional) | — | Up to 8 audio inputs. Unconnected slots are automatically skipped. |
| `mode` | `mix` / `mix_loop` / `concat` | `mix` | How multiple tracks are combined. |
| `output_sample_rate` | `INT` (`0` – `192000`) | `0` | Target output sample rate in Hz. `0` automatically uses the highest sample rate among connected inputs. |
| `channel_mode` | `auto` / `stereo` / `mono` | `auto` | Output channel layout. `auto` uses the maximum channel count among connected inputs. |
| `limiter_mode` | `none` / `hard_clip` / `soft_clip` / `normalize` | `none` | Output limiting applied after master gain (`normalize` targets `-0.1 dBFS`). |

#### Outputs

| Output | Type | Description |
| :--- | :--- | :--- |
| `audio` | `AUDIO` | Mixed or concatenated output audio tensor (`[B, C, T]` + `sample_rate`). |

#### UI Controls

- **Fader drag**: Adjust channel or master gain from `-60.0 dB` to `+12.0 dB`.
- **Fader double-click**: Reset fader to `0.0 dB`.
- **`M` (Mute) / `S` (Solo)**: Mute individual channels (or master) and solo one or more connected channels.
- **`▶` / `⏸` / `■` / Loop / Seek**: Real-time Web Audio playback of the last executed inputs.
- **`Reset 0 dB`**: Resets all channel and master faders and Mute/Solo states (keeps the transport Loop toggle).
- **`EST` badge**: Indicates that channel settings were modified after the last execution; re-run the workflow to apply changes to the output pin.

### Notes

- Temporary preview WAV files are stored under ComfyUI's `temp/mam8_preview/` directory and old preview files for the same node are automatically cleaned up on each execution.
- If no audio inputs are connected, the node safely outputs short silence (`1024` samples) using the configured sample rate (or `44100 Hz` when set to `0`).

### License

MIT License

---

<a id="日本語"></a>
## 日本語

ComfyUI 用の DAW コンソール風 **8チャンネル＋マスター オーディオミキサー** カスタムノードです。縦型 LED ピークメーター、メタリックフェーダー、`M`（ミュート）／`S`（ソロ）、さらに Web Audio API によるブラウザ上でのリアルタイム試聴・ライブピークメーターを備えています。

### 主な機能

- **最大 8 スロットのミックス／連結**：`audio_1` 〜 `audio_8` の入力を、サンプルレート・チャンネル数・バッチサイズを自動統一して合成します。
- **3 つの合成モード（`mode`）**：
  - `mix`：最長トラックの長さに合わせ、短いトラックの後ろを無音で埋めて合成します。
  - `mix_loop`：最長トラックの長さに合わせ、短いトラックを先頭から繰り返しリピートして合成します（最長トラックの終端でカット）。
  - `concat`：接続されているトラックを順番に連結します。
- **DAW コンソール風 UI**：
  - ピークホールド線・`0 dB` 基準線・クリップ赤表示を備えた縦型セグメント LED 風 PEAK メーター。
  - `+12.0 dB` 〜 `-60.0 dB` 対応の縦型メタリックフェーダーと 10 段階目盛り（`+6, 0, -5, -10, -15, -20, -30, -40, -50, -60 dB`）。フェーダーのダブルクリックで `0.0 dB` にリセットできます。
  - 各チャンネルの **Mute (`M`)** ／ **Solo (`S`)**、**MASTER Mute (`M`)**、一括リセット（**Reset 0 dB**）に対応。
  - ノード上部を省スペースにまとめた 2×2 設定グリッド。
- **リアルタイム試聴 & ライブ PEAK メーター（Web Audio API）**：
  - ノード内の `▶`（再生／一時停止）・`■`（停止）・リピートボタン・シークバーで、ワークフローを再実行せずにミックスを聴きながら調整できます。
  - 再生中にフェーダー・`M`／`S`・`limiter_mode` を変更すると即座に音とメーターへ反映されます（`mix` / `mix_loop` / `concat` いずれも対応）。
  - `0 dBFS` を超える入力音声もスケーリング係数付きでプレビュー書き出しし、Web Audio 側で復元してヘッドルームを再現します。
- **出力リミッター（`limiter_mode`）**：`none` / `hard_clip` / `soft_clip`（`tanh`）/ `normalize`（`-0.1 dBFS` 天井）から選択できます。

### インストール方法

#### 手動インストール（Git Clone）

```bash
cd ComfyUI/custom_nodes
git clone https://github.com/trance-supura/comfyui_multi_audio_mixer.git
```

配置後、ComfyUI を再起動してください。追加の外部ライブラリは不要です（ComfyUI 標準の `torch` / `torchaudio` / `numpy` のみで動作します）。

#### ComfyUI Manager / Comfy Registry

ComfyUI Manager で **Multi Audio Mixer (8-Slot)**（`comfyui_multi_audio_mixer`）を検索してインストールし、ComfyUI を再起動してください。

### 基本的な使い方

1. `audio` カテゴリから **Multi Audio Mixer (8-Slot)** を追加します。
2. `audio_1` 〜 `audio_8` に 1〜8 個の `AUDIO` を接続します（**Multi Audio Loader (8-Slot)** と組み合わせる場合は `empty_slot_mode = none` 推奨）。
3. **まず 1 回ワークフローを実行**します。各チャンネルのピーク計測とプレビュー用一時 WAV の生成が行われ、`▶` ボタンとシークバーが有効になります。
4. `▶` でリアルタイム試聴しながら、フェーダー・`M`・`S`・`limiter_mode` で音量バランスを調整します。
   - 前回実行時からチャンネル設定を変更すると **`EST`**（推定値）バッジが点灯します。「まだ下流の `audio` 出力へ反映されていない状態」の目印になります。
5. バランスが決まったら **もう 1 回ワークフローを実行**すると、調整後の設定が最終出力 `audio` に確定反映され、`EST` バッジが消えます。

### パラメータ一覧

#### 入力

| 項目名 | 型 / 選択肢 | 既定値 | 説明 |
| :--- | :--- | :--- | :--- |
| `audio_1` 〜 `audio_8` | `AUDIO`（任意） | — | 最大 8 チャンネルの音声入力。未接続スロットは自動的にスキップされます。 |
| `mode` | `mix` / `mix_loop` / `concat` | `mix` | 合成モード（無音埋めミックス／短トラックループミックス／順番に連結）。 |
| `output_sample_rate` | `INT`（`0` 〜 `192000`） | `0` | 出力サンプルレート（Hz）。`0` の場合は接続入力のうち最も高いサンプルレートへ自動リサンプリングします。 |
| `channel_mode` | `auto` / `stereo` / `mono` | `auto` | 出力チャンネル構成。`auto` は接続入力中の最大チャンネル数に統一します。 |
| `limiter_mode` | `none` / `hard_clip` / `soft_clip` / `normalize` | `none` | マスターゲイン適用後のリミッター処理（`normalize` はピーク `-0.1 dBFS` を上限に正規化）。 |

#### 出力

| 項目名 | 型 | 説明 |
| :--- | :--- | :--- |
| `audio` | `AUDIO` | ミックスまたは連結後の音声データ（`[B, C, T]` と `sample_rate`）。 |

### ミキサー UI の操作

- **フェーダーのドラッグ**：`-60.0 dB` 〜 `+12.0 dB` の範囲で音量を調整します。
- **フェーダーのダブルクリック**：`0.0 dB` にリセットします。
- **`M`（Mute）／ `S`（Solo）**：チャンネル単位（および MASTER）のミュート・ソロ切り替えを行います。
- **`▶` / `⏸` / `■` / リピート / シークバー**：直近の実行データを使ったリアルタイム試聴コントロールです。
- **`Reset 0 dB`**：全チャンネルと MASTER のゲイン・Mute・Solo を初期状態へ戻します（リピート設定は保持）。
- **`EST` バッジ**：前回実行時からチャンネル設定が変わっていることを示します。下流へ反映するにはワークフローを再実行してください。

### 補足

- プレビュー用の一時 WAV ファイルは ComfyUI の `temp/mam8_preview/` に書き出され、同じノードを再実行すると古い一時ファイルは自動で削除されます。
- 音声が 1 つも接続されていない場合は、エラーにせず短い無音（`1024` サンプル）を安全に出力します。

### ライセンス

MIT License

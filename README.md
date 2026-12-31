# ComfyUI Multi Audio Mixer (8-Slot)

[English](#english) | [日本語](#%E6%97%A5%E6%9C%AC%E8%AA%9E)

---

<a id="english"></a>

## English

A DAW-console-style **8-channel + Master audio mixer** custom node for ComfyUI with a **Master waveform timeline**, vertical LED peak meters, metallic faders, mute/solo controls, keyboard fine-tuning, and real-time browser auditioning powered by the Web Audio API.

<!-- Uncomment and replace with your own screenshot --> <!-- ![Multi Audio Mixer (8-Slot) UI](assets/screenshot.png) -->

### Features

* **8-Slot Audio Mixing & Concatenation**: Combine up to 8 `AUDIO` inputs (`audio_1` – `audio_8`) with automatic sample-rate, channel-count, and batch-size alignment.
* **3 Combine Modes**:
  * `mix`: Aligns all tracks to the longest track by padding shorter tracks with silence.
  * `mix_loop`: Aligns all tracks to the longest track by looping shorter tracks from the beginning and trimming at the end of the longest track.
  * `concat`: Concatenates connected tracks sequentially (with dashed track-boundary lines and `CHx` labels on the waveform).
* **Master Waveform Timeline & Integrated Seeking *(v1.1.0)***:
  * High-DPI, resizable DAW-style **Master waveform display** positioned directly above the fader bank.
  * Click or drag anywhere on the waveform to seek the playhead directly (replaces the separate seek bar). Includes hover time guide/tooltip and red clip indicators above/below `±1.0` (`0 dBFS`).
  * Automatically switches between 1-lane (mono) and 2-lane (stereo L/R) layout according to `channel_mode` while keeping the panel height fixed.
* **Auto-Peak Jump & Full-Sample Measured Peak Sync *(v1.1.0)***:
  * **`Peak`** button in the transport bar jumps the playhead directly to the true maximum peak position under the current mixer settings (`mode`, `channel_mode`, faders, `M`/`S`, and `limiter_mode`).
  * Finalized waveform rendering performs a full-sample scan (no downsampling artifacts) and caches the result so the **Master meter**, **`Peak` button**, and waveform peak marker stay in sync—even while the **`EST`** badge is lit.
  * Master fader, Master mute, and `limiter_mode` updates reflect instantaneously from cached peak data without waiting for a re-scan.
* **DAW-Style Console UI & Keyboard Control**:
  * Vertical segmented LED peak meters with peak-hold bars, `0 dB` reference line, and clip indicators.
  * Metallic vertical faders (`+12.0 dB` to `-60.0 dB`) with a 10-step scale (`+6, 0, -5, -10, -15, -20, -30, -40, -50, -60 dB`). Double-click any fader to reset to `0.0 dB`.
  * **Keyboard fine-tuning *(v1.1.0)***: Click a fader's **dB readout** or **metal thumb** to focus it without changing the value, then use `↑` / `↓` (`±0.1 dB`) or `Shift + ↑` / `↓` (`±1.0 dB`).
  * Per-channel **Mute (`M`)** and **Solo (`S`)** buttons, **Master Mute (`M`)**, and **Reset 0 dB**.
  * Compact 2×2 parameter header layout.
* **Real-Time Audition & Live Peak Meters (Web Audio API)**:
  * Play / Pause (`▶` / `⏸`), Stop (`■`), Loop toggle, **`Peak`** jump, and integrated waveform seek right inside the node.
  * Adjust faders, Mute/Solo, `channel_mode` (including real-time `mono` downmix as `0.5 * (L + R)` *(v1.1.0)*), and `limiter_mode` live while listening without re-running the workflow.
  * Supports `mix`, `mix_loop`, and `concat` playback in real time, preserving headroom above `0 dBFS` via preview scaling.
* **Output Limiter Options**: `none`, `hard_clip`, `soft_clip` (`tanh`), and `normalize` (`-0.1 dBFS` ceiling). See [Limiter Modes (`limiter_mode`)](#limiter-modes-en) for details.

### Installation

No extra Python packages beyond standard ComfyUI dependencies (`torch`, `torchaudio`, `numpy`) are required.

#### Option 1: ComfyUI Manager / Custom Nodes Manager (Recommended)

1. Open ComfyUI and navigate to **Manager** → **Custom Nodes Manager**.
2. Search for **`Multi Audio Mixer (8-Slot)`** (you can also search by package ID **`comfyui_multi_audio_mixer`** or publisher **`trance-supura`**).
3. Click **Install** on **Multi Audio Mixer (8-Slot)** (`trance-supura`) and wait for installation to complete.
4. **Restart ComfyUI** and reload your browser tab.

> **Tip:** If it does not appear in search results yet, refresh the node list in ComfyUI Manager and search again. You can also install it via **Install via Git URL** (if available in your Manager version) using: `https://github.com/trancesupura/comfyui-multi-audio-mixer.git`

#### Option 2: Git Clone (Manual)

```bash
cd ComfyUI/custom_nodes
git clone https://github.com/trancesupura/comfyui-multi-audio-mixer.git
```

Restart ComfyUI after installation.

### Quick Workflow

1. Add **Multi Audio Mixer (8-Slot)** (`audio` category) to your workflow.
2. Connect 1 to 8 `AUDIO` sources to `audio_1` – `audio_8` (works seamlessly with **Multi Audio Loader (8-Slot)** with `empty_slot_mode = none`).
3. **Run the workflow once** to measure input peaks, generate temporary preview audio in ComfyUI's `temp/mam8_preview/` folder, and render the **Master waveform**.
4. Click `▶` on the node to audition the mix in real time, click **`Peak`** to jump to the loudest peak, or click/drag the waveform to seek while adjusting faders (mouse or `↑`/`↓`), `M` / `S`, `channel_mode`, and `limiter_mode`.
   * For YouTube / lossy compression (AAC, MP3, Opus), keeping the Master peak around **`-1.0 dB`** is recommended to avoid inter-sample (true-peak) clipping during encoding.
   * When settings change after the last execution, an **`EST`** badge appears to indicate changes have not yet been committed to downstream nodes.
5. **Run the workflow once more** after finalizing the balance to output the rendered `audio` to downstream nodes (`EST` clears).

### Node Reference

#### Inputs

| Input | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `audio_1` – `audio_8` | `AUDIO` (Optional) | — | Up to 8 audio inputs. Unconnected slots are automatically skipped. |
| `mode` | `mix` / `mix_loop` / `concat` | `mix` | How multiple tracks are combined. |
| `output_sample_rate` | `INT` (`0` – `192000`) | `0` | Target output sample rate in Hz. `0` automatically uses the highest sample rate among connected inputs. |
| `channel_mode` | `auto` / `stereo` / `mono` | `auto` | Output, waveform display, and audition channel layout. `auto` uses the maximum channel count among connected inputs; `mono` downmixes to 1ch in output, waveform, and browser preview. |
| `limiter_mode` | `none` / `hard_clip` / `soft_clip` / `normalize` | `none` | Output limiting applied after master gain. See [Limiter Modes](#limiter-modes-en). |

#### Outputs

| Output | Type | Description |
| :--- | :--- | :--- |
| `audio` | `AUDIO` | Mixed or concatenated output audio tensor (`[B, C, T]` + `sample_rate`). |

<a id="limiter-modes-en"></a>

### Limiter Modes (`limiter_mode`)

Applied to the summed waveform **after** channel gains and master gain:

| Mode | Processing | Behavior & Character | Best For |
| :--- | :--- | :--- | :--- |
| `none` | No processing (pass-through) | Keeps `float32` samples as-is, even above `±1.0` (`0 dBFS`). | Downstream mastering/limiting or preserving raw floating-point headroom. |
| `hard_clip` | `torch.clamp(x, -1.0, 1.0)` | Cuts samples strictly above `±1.0` (`0 dBFS`) while leaving samples within `[-1.0, 1.0]` completely untouched. Sharp waveform truncation introduces harsh harmonic distortion on heavy peaks. | Catching brief, occasional overs with zero change below `0 dBFS`, or deliberate aggressive clipping. |
| `soft_clip` | `torch.tanh(x)` | Smoothly saturates and compresses peaks asymptotically toward `±1.0` (`0 dBFS`). Produces gentler, rounder saturation than `hard_clip`, but subtly compresses even signals **below** `0 dBFS` (e.g., `0.5` \[`-6.0 dBFS`\] → `0.462` \[`-6.7 dBFS`\], `1.0` \[`0.0 dBFS`\] → `0.762` \[`-2.4 dBFS`\], `2.0` \[`+6.0 dBFS`\] → `0.964` \[`-0.3 dBFS`\]). | Taming hot mixes and peaks naturally with smoother saturation. |
| `normalize` | Peak scaling to `-0.1 dBFS` (`~0.98855`) | Only activates when the overall peak exceeds `-0.1 dBFS`. Multiplies the entire waveform by a constant factor so the peak lands at `-0.1 dBFS`, preserving waveform shape and dynamics. | Keeping full dynamics intact without any clipping or harmonic distortion. |

* **Real-time preview note**: In the browser Web Audio engine, `hard_clip` and `soft_clip` are approximated with a `WaveShaperNode` (8,192-point curve mapped across `±8.0`, approx. `+18.06 dB`). For `normalize`, the preview scales audio using the measured/cached master peak.

### UI Controls

* **Fader drag**: Adjust channel or master gain from `-60.0 dB` to `+12.0 dB`.
* **Fader keyboard fine-tuning *(v1.1.0)***: Click the **dB readout** or **fader thumb** to focus (blue outline) without jumping the value. Press `↑` / `↓` for `±0.1 dB`, `Shift + ↑` / `↓` for `±1.0 dB`, `Tab` / `Shift + Tab` to move between faders, and `Esc` to unfocus.
* **Fader double-click**: Reset fader to `0.0 dB`.
* **`M` (Mute) / `S` (Solo)**: Mute individual channels (or master) and solo one or more connected channels.
* **`▶` / `⏸` / `■` / Loop**: Real-time Web Audio playback of the last executed inputs.
* **`Peak` button *(v1.1.0)***: Jumps to the true maximum peak position and briefly shows a `MAX MM:SS.S · dB` label on the waveform.
* **Waveform click / drag *(v1.1.0)***: Seeks the playhead directly across the timeline with a hover timestamp guide.
* **`Reset 0 dB`**: Resets all channel and master faders and Mute/Solo states (keeps the transport Loop toggle).
* **`EST` badge**: Indicates that settings were modified after the last execution; re-run the workflow to apply changes to the output pin.

### Notes

* Temporary preview WAV files are stored under ComfyUI's `temp/mam8_preview/` directory and old preview files for the same node are automatically cleaned up on each execution.
* If no audio inputs are connected, the node safely outputs short silence (`1024` samples) using the configured sample rate (or `44100 Hz` when set to `0`).

### Changelog

* **v1.1.1**
  * Added a workaround (`linkNode` helper) to avoid static **YARA false positives** triggered by `.connect(` calls in the Web Audio routing code.
  * Fixed UI display and styling issues (updated console stylesheet to `v13` and cleaned up legacy style IDs).
* **v1.1.0**
  * Added a high-DPI, resizable **Master waveform timeline** above the fader bank with `concat` boundary labels and red clip markers (`> 0 dBFS`).
  * Integrated seeking directly into the waveform canvas (click/drag with hover guide and timestamp chip).
  * Linked waveform lanes (1-lane mono / 2-lane stereo) and Web Audio browser auditioning (`mono` downmix) to `channel_mode`.
  * Added the **`Peak`** jump button with a waveform marker and temporary peak readout label.
  * Switched finalized waveform rendering to full-sample scanning and unified cached measured peaks across the Master meter, `Peak` button, and waveform display (including while `EST` is lit).
  * Added keyboard fader fine-tuning (`↑` / `↓` for `±0.1 dB`, `Shift + ↑` / `↓` for `±1.0 dB`) with non-jumping focus via the dB label or fader thumb.
* **v1.0.4**
  * 8-slot DAW console UI, Web Audio live preview, LED peak meters, Mute/Solo, and limiter modes.

### License

MIT License

---

<a id="日本語"></a>

## 日本語

ComfyUI 用の DAW コンソール風 **8チャンネル＋マスター オーディオミキサー** カスタムノードです。**Master 波形タイムライン**、縦型 LED ピークメーター、メタリックフェーダー、`M`（ミュート）／`S`（ソロ）、**キーボード微調整**、さらに Web Audio API によるブラウザ上でのリアルタイム試聴・ライブピークメーターを備えています。

### 主な機能

* **最大 8 スロットのミックス／連結**：`audio_1` 〜 `audio_8` の入力を、サンプルレート・チャンネル数・バッチサイズを自動統一して合成します。
* **3 つの合成モード（`mode`）**：
  * `mix`：最長トラックの長さに合わせ、短いトラックの後ろを無音で埋めて合成します。
  * `mix_loop`：最長トラックの長さに合わせ、短いトラックを先頭から繰り返しリピートして合成します（最長トラックの終端でカット）。
  * `concat`：接続されているトラックを順番に連結します（波形上に破線の境界線と `CHx` ラベルを表示）。
* **Master 波形タイムライン & 波形一体型シーク *(v1.1.0)***：
  * 8 トラックのフェーダー群のすぐ上に、高 DPI・リサイズ対応の **Master 波形** を表示します。
  * 従来の細いシークバーを波形エリアに統合し、**波形上のクリック／ドラッグで再生位置（プレイヘッド）を直接シーク**できます（ホバー時はガイド線と時刻チップを表示、`±1.0` 超のクリップ箇所は上下端に赤線表示）。
  * `channel_mode` に応じて 1 段（モノラル）／ 2 段（ステレオ L/R）を固定高さのまま自動切替します。
* **`Peak` ジャンプ & 全サンプル走査による実測ピーク同期 *(v1.1.0)***：
  * トップバーの **`Peak`** ボタンで、現在の設定（`mode` / `channel_mode` / 各フェーダー / `M`・`S` / `limiter_mode`）での最大 PEAK 位置へ即座にシークし、波形下端にマーカーを表示します。
  * 確定波形描画で間引きなしの全サンプル走査を行い、**`EST` 点灯中でも `MASTER` メーター・`Peak` ボタン・波形マーカーの実測ピーク値を一致**させて表示します。
  * `MASTER` フェーダーや `limiter_mode` の変更時はキャッシュから即座に追従します。
* **DAW コンソール風 UI & キーボード微調整**：
  * ピークホールド線・`0 dB` 基準線・クリップ赤表示を備えた縦型セグメント LED 風 PEAK メーター。
  * `+12.0 dB` 〜 `-60.0 dB` 対応の縦型メタリックフェーダーと 10 段階目盛り（`+6, 0, -5, -10, -15, -20, -30, -40, -50, -60 dB`）。フェーダーのダブルクリックで `0.0 dB` にリセットできます。
  * **キーボード微調整 *(v1.1.0)***：フェーダー下の **dB 数値** または **つまみ（金属キャップ）** をクリックしてフォーカス（青い枠線表示）すると、値を跳ねさせずに `↑` / `↓`（`±0.1 dB`）や `Shift + ↑` / `↓`（`±1.0 dB`）で微調整できます。
  * 各チャンネルの **Mute (`M`)** ／ **Solo (`S`)**、**MASTER Mute (`M`)**、一括リセット（**Reset 0 dB**）に対応。
  * ノード上部を省スペースにまとめた 2×2 設定グリッド。
* **リアルタイム試聴 & ライブ PEAK メーター（Web Audio API）**：
  * ノード内の `▶`（再生／一時停止）・`■`（停止）・リピートボタン・**`Peak`** ボタン・波形一体型シークで、ワークフローを再実行せずにミックスを聴きながら調整できます。
  * 再生中にフェーダー・`M`／`S`・`channel_mode`（`mono` 時の `0.5 * (L + R)` ダウンミックス対応 *(v1.1.0)*）・`limiter_mode` を変更すると即座に音とメーターへ反映されます（`mix` / `mix_loop` / `concat` いずれも対応）。
  * `0 dBFS` を超える入力音声もスケーリング係数付きでプレビュー書き出しし、Web Audio 側で復元してヘッドルームを再現します。
* **出力リミッター（`limiter_mode`）**：`none` / `hard_clip` / `soft_clip`（`tanh`）/ `normalize`（`-0.1 dBFS` 天井）から選択できます。詳細は [リミッターモード詳細](#limiter-modes-ja) を参照してください。

### インストール方法

追加の外部ライブラリは不要です（ComfyUI 標準の `torch` / `torchaudio` / `numpy` のみで動作します）。

#### 方法 1：ComfyUI Manager（カスタムノードマネージャー）からインストール（推奨）

1. ComfyUI を開き、メニューから **Manager** → **Custom Nodes Manager** を開きます。
2. 検索欄に **`Multi Audio Mixer (8-Slot)`** と入力します（パッケージ ID の **`comfyui_multi_audio_mixer`** やパブリッシャー名の **`trance-supura`** でも検索できます）。
3. 表示された **Multi Audio Mixer (8-Slot)**（作成者：`trance-supura`）の **Install** をクリックし、完了まで待ちます。
4. **ComfyUI を再起動**し、ブラウザのタブを再読み込みします。

> **補足：** 検索結果に出てこない場合は、ComfyUI Manager でノード一覧を更新してから再度検索してください。また、お使いの Manager バージョンに **Install via Git URL** がある場合は、以下の URL を入力して導入することもできます： `https://github.com/trancesupura/comfyui-multi-audio-mixer.git`

#### 方法 2：手動インストール（Git Clone）

```bash
cd ComfyUI/custom_nodes
git clone https://github.com/trancesupura/comfyui-multi-audio-mixer.git
```

配置後、ComfyUI を再起動してください。

### 基本的な使い方

1. `audio` カテゴリから **Multi Audio Mixer (8-Slot)** を追加します。
2. `audio_1` 〜 `audio_8` に 1〜8 個の `AUDIO` を接続します（**Multi Audio Loader (8-Slot)** と組み合わせる場合は `empty_slot_mode = none` 推奨）。
3. **まず 1 回ワークフローを実行**します。各チャンネルのピーク計測・プレビュー用一時 WAV の生成・**Master 波形** の描画が自動で行われます。
4. `▶` でリアルタイム試聴したり、**`Peak`** ボタンや波形クリック／ドラッグで最大ピーク箇所へ移動したりしながら、フェーダー（マウスまたは `↑`/`↓`）・`M`・`S`・`channel_mode`・`limiter_mode` で音量バランスを調整します。
   * **YouTube 投稿・AAC / MP3 / Opus 変換向け**は、変換時のピーク超過（トゥルーピーク）を防ぐため `MASTER` を **`-1.0 dB`** 前後に収めるのがおすすめです。
   * 前回実行時から設定を変更すると **`EST`**（推定値）バッジが点灯します。「まだ下流の `audio` 出力へ反映されていない状態」の目印になります。
5. バランスが決まったら **もう 1 回ワークフローを実行**すると、調整後の設定が最終出力 `audio` に確定反映され、`EST` バッジが消えます。

### パラメータ一覧

#### 入力

| 項目名 | 型 / 選択肢 | 既定値 | 説明 |
| :--- | :--- | :--- | :--- |
| `audio_1` 〜 `audio_8` | `AUDIO`（任意） | — | 最大 8 チャンネルの音声入力。未接続スロットは自動的にスキップされます。 |
| `mode` | `mix` / `mix_loop` / `concat` | `mix` | 合成モード（無音埋めミックス／短トラックループミックス／順番に連結）。 |
| `output_sample_rate` | `INT`（`0` 〜 `192000`） | `0` | 出力サンプルレート（Hz）。`0` の場合は接続入力のうち最も高いサンプルレートへ自動リサンプリングします。 |
| `channel_mode` | `auto` / `stereo` / `mono` | `auto` | 実際の出力・波形表示・試聴のチャンネル構成。`auto` は接続入力中の最大チャンネル数に統一し、`mono` は出力・波形・試聴ともに 1ch モノラル合算します。 |
| `limiter_mode` | `none` / `hard_clip` / `soft_clip` / `normalize` | `none` | マスターゲイン適用後のリミッター処理。詳細は下記 [リミッターモード詳細](#limiter-modes-ja) を参照してください。 |

#### 出力

| 項目名 | 型 | 説明 |
| :--- | :--- | :--- |
| `audio` | `AUDIO` | ミックスまたは連結後の音声データ（`[B, C, T]` と `sample_rate`）。 |

<a id="limiter-modes-ja"></a>

### リミッターモード詳細（`limiter_mode`）

各チャンネルのゲインとマスターゲインを適用した後の波形に対して処理を行います。

| モード | 処理内容 | 挙動・音質の特徴 | 向いている用途 |
| :--- | :--- | :--- | :--- |
| `none` | 処理なし（そのまま出力） | `±1.0`（`0 dBFS`）を超えた値も `float32` テンソルのまま保持します。 | 後段のノードや外部 DAW でリミッター・マスタリングを行う場合。 |
| `hard_clip` | `torch.clamp(x, -1.0, 1.0)` | `±1.0`（`0 dBFS`）を超えたサンプル値を機械的に切り捨てます。`0 dBFS` 以下の波形は一切変化しない反面、大きく超過すると波形の上下が平らに削れてデジタルクリップ特有の硬い歪み（高調波）が出ます。 | `0 dBFS` 未満の音を完全に無加工のまま保ちつつ、ごく一瞬のピーク超過だけ止めたい場合（または意図的なハードクリップ）。 |
| `soft_clip` | `torch.tanh(x)` | 双曲線正接関数（`tanh`）で、`±1.0`（`0 dBFS`）に近づくほど滑らかに圧縮・丸め込みます。角が立たないため `hard_clip` より耳障りになりにくいのが特徴ですが、`0 dBFS` 未満でも値に応じてわずかに圧縮されます（目安：`0.5` \[`-6.0 dBFS`\] → `0.462` \[`-6.7 dBFS`\]、`1.0` \[`0.0 dBFS`\] → `0.762` \[`-2.4 dBFS`\]、`2.0` \[`+6.0 dBFS`\] → `0.964` \[`-0.3 dBFS`\]）。 | 過大入力やピークを自然なサチュレーション感で抑えたい場合。 |
| `normalize` | ピークを `-0.1 dBFS`（約 `0.98855`）へ正規化 | 全体の絶対値ピークが `-0.1 dBFS` を超えているときのみ、ピークが `-0.1 dBFS` に収まるよう波形全体に一定の減衰ゲインを掛けます（波形の形やダイナミクスは崩れません。`-0.1 dBFS` 以下なら無処理）。 | 歪みを一切出さず、ダイナミクスを保ったまま音割れだけ防ぎたい場合。 |

* **プレビュー再生時の補足**：ブラウザ上の Web Audio 試聴では、`hard_clip` / `soft_clip` は `WaveShaperNode`（`8,192` サンプルのカーブ、`±8.0`＝約 `+18.06 dB` レンジ）で再現しています。`normalize` は実測／キャッシュされたマスターピークを基準に全体をスケーリングします。

### ミキサー UI の操作

* **フェーダーのドラッグ**：`-60.0 dB` 〜 `+12.0 dB` の範囲で音量を調整します。
* **フェーダーのキーボード微調整 *(v1.1.0)***：**dB 数値** または **つまみ（金属キャップ）** をクリックしてフォーカス（青い枠線表示）すると、値を変えずに選択できます。`↑` / `↓` で `±0.1 dB`、`Shift + ↑` / `↓` で `±1.0 dB`、`Tab` / `Shift + Tab` で隣のフェーダーへ移動、`Esc` でフォーカス解除できます。
* **フェーダーのダブルクリック**：`0.0 dB` にリセットします。
* **`M`（Mute）／ `S`（Solo）**：チャンネル単位（および MASTER）のミュート・ソロ切り替えを行います。
* **`▶` / `⏸` / `■` / リピート**：直近の実行データを使ったリアルタイム試聴コントロールです。
* **`Peak` ボタン *(v1.1.0)***：最大 PEAK 位置へワンクリックで移動し、波形上にマーカーと一時ラベル（`MAX MM:SS.S · dB`）を表示します。
* **波形クリック／ドラッグ *(v1.1.0)***：波形上で直接シークできます（ホバー時は時刻ガイドを表示）。
* **`Reset 0 dB`**：全チャンネルと MASTER のゲイン・Mute・Solo を初期状態へ戻します（リピート設定は保持）。
* **`EST` バッジ**：前回実行時から設定が変わっていることを示します。下流へ反映するにはワークフローを再実行してください。

### 補足

* プレビュー用の一時 WAV ファイルは ComfyUI の `temp/mam8_preview/` に書き出され、同じノードを再実行すると古い一時ファイルは自動で削除されます。
* 音声が 1 つも接続されていない場合は、エラーにせず短い無音（`1024` サンプル）を安全に出力します。

### 更新履歴

* **v1.1.1**
  * Web Audio ルーティングの `.connect(` 文字列による **YARA 誤検知対策**（`linkNode` ヘルパー経由での接続処理）を追加
  * UI の表示・スタイル周りのバグ修正（スタイルシート `v13` への更新および旧スタイル ID の整理）
* **v1.1.0**
  * フェーダー群の上に高 DPI・リサイズ対応の **Master 波形タイムライン** を追加（`concat` 境界表示・クリップ赤線表示対応）
  * シークバーを波形エリアへ統合し、クリック／ドラッグでの直接シークとホバー時刻表示に対応
  * `channel_mode` に応じた波形段数（1段 / 2段）の自動切替と、ブラウザ試聴時の `mono` ダウンミックスを追加
  * **`Peak` ジャンプボタン** を追加し、最大ピーク位置への移動と波形上マーカー表示に対応
  * 確定波形描画を全サンプル走査に統一し、`EST` 点灯中でも `MASTER` メーター・`Peak` ボタン・波形表示の実測ピークが一致するよう改善
  * 全フェーダーでキーボードの `↑` / `↓`（`±0.1 dB`）・`Shift + ↑` / `↓`（`±1.0 dB`）による微調整と、値を動かさないフォーカス操作に対応
* **v1.0.4**
  * 8 スロットのピークミキサー UI・Web Audio ライブプレビュー・LED メーター・Mute/Solo・リミッターモードを搭載

### ライセンス

MIT License
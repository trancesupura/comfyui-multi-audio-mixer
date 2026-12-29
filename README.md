# ComfyUI Multi Audio Mixer (8-Slot)

[English](#english) | [日本語](#%E6%97%A5%E6%9C%AC%E8%AA%9E)

---

<a id="english"></a>

## English

<img width="1696" height="1326" alt="スクリーンショット 2026-12-29 16 27" src="https://github.com/user-attachments/assets/cf84e92f-a709-4220-8702-18e4b80820e3" />

A DAW-style **8-channel + Master audio mixer** custom node for ComfyUI. Mix up to 8 audio tracks with visual peak meters, faders, mute/solo buttons, and **real-time browser preview** right inside the node.

<!-- Uncomment and replace with your own screenshot --> <!-- ![Multi Audio Mixer (8-Slot) UI](assets/screenshot.png) -->

### Features

* **Mix or Join Up to 8 Tracks**: Connect up to 8 audio sources (`audio_1` – `audio_8`). Differences in sample rate, mono/stereo, and track length are handled automatically.
* **3 Combine Modes**:
  * `mix`: Plays tracks together, padding shorter tracks with silence until the longest track ends.
  * `mix_loop`: Plays tracks together and automatically loops shorter tracks until the longest track ends.
  * `concat`: Joins all connected tracks one after another in order.
* **Easy-to-Use Mixer Console**:
  * Color-coded **PEAK meters** with peak-hold bars and clipping warnings.
  * Smooth vertical **faders** (`+12.0 dB` to `-60.0 dB`). Double-click any fader to reset it to `0.0 dB`.
  * **Mute (`M`)** and **Solo (`S`)** buttons for each channel, **Master Mute (`M`)**, and a **Reset 0 dB** button.
  * Clean 2×2 settings layout at the top of the node.
* **Live Preview in Your Browser**:
  * Play / Pause (`▶` / `⏸`), Stop (`■`), Loop toggle, and seek bar built right into the node.
  * Adjust volume, Mute/Solo, and limiter settings **while listening**—no need to re-run the workflow for every tweak.
* **Volume Protection (Limiter)**: Choose how to handle loud peaks (`none`, `hard_clip`, `soft_clip`, or `normalize`). See [Limiter Modes](#limiter-modes-en) below.

### Installation

No extra libraries are needed—it works out of the box with standard ComfyUI.

#### Option 1: ComfyUI Manager (Recommended)

1. Open ComfyUI and go to **Manager** → **Custom Nodes Manager**.
2. Search for **`Multi Audio Mixer (8-Slot)`** (or **`trance-supura`**).
3. Click **Install** on **Multi Audio Mixer (8-Slot)** and wait for it to finish.
4. **Restart ComfyUI** and refresh your browser tab.

> **Tip:** If it doesn't show up yet, refresh the list in ComfyUI Manager and search again. You can also use **Install via Git URL** (if available) with: `https://github.com/trancesupura/comfyui-multi-audio-mixer.git`

#### Option 2: Manual Install (Git Clone)

```bash
cd ComfyUI/custom_nodes
git clone https://github.com/trancesupura/comfyui-multi-audio-mixer.git
```

Restart ComfyUI after cloning.

### How to Use

1. Add **Multi Audio Mixer (8-Slot)** from the `audio` menu.
2. Connect 1 to 8 audio outputs to `audio_1` – `audio_8` (pairs nicely with **Multi Audio Loader (8-Slot)** set to `empty_slot_mode = none`).
3. **Run the workflow once** to load your tracks into the mixer and enable the preview player.
4. Click **`▶`** to listen and adjust faders, **`M` / `S`**, and **`limiter_mode`** until it sounds right.
   * When you change settings after a run, an **`EST`** badge appears as a reminder that your new settings haven't been sent to the next node yet.
5. **Run the workflow once more** to finalize the mix and send it to downstream nodes (`EST` will disappear).

### Settings Reference

#### Inputs

| Setting | Options / Range | Default | What it does |
| :--- | :--- | :--- | :--- |
| `audio_1` – `audio_8` | `AUDIO` (Optional) | — | Up to 8 audio tracks. Unconnected slots are skipped automatically. |
| `mode` | `mix` / `mix_loop` / `concat` | `mix` | How tracks are combined (layered, layered with looping, or placed end-to-end). |
| `output_sample_rate` | `0` – `192000` (Hz) | `0` | Output audio quality (sample rate). `0` automatically matches the highest quality among connected tracks. |
| `channel_mode` | `auto` / `stereo` / `mono` | `auto` | Output channel layout. `auto` uses stereo if any connected track is stereo. |
| `limiter_mode` | `none` / `hard_clip` / `soft_clip` / `normalize` | `none` | How to control loud peaks after the master fader. See [Limiter Modes](#limiter-modes-en). |

#### Output

| Output | Type | Description |
| :--- | :--- | :--- |
| `audio` | `AUDIO` | The finished mixed or joined audio in standard ComfyUI `AUDIO` format (mono/stereo and sample rate unified). |

<a id="limiter-modes-en"></a>

### Limiter Modes (`limiter_mode`)

Controls what happens when the mixed audio gets too loud (above `0 dB`):

| Mode | How it sounds / behaves | Best for |
| :--- | :--- | :--- |
| `none` | No limiting applied. Audio is passed through as-is. | Sending audio to another mastering/limiter node. |
| `hard_clip` | Strictly cuts off any sound above `0 dB`. Audio below `0 dB` stays untouched, but heavy peaks will sound harshly distorted. | Catching rare, brief spikes without changing the rest of the sound. |
| `soft_clip` | Smoothly rounds off loud peaks for a warmer, softer saturation than `hard_clip`. Slightly compresses quieter audio as well. | Taming loud mixes naturally with gentle warmth. |
| `normalize` | Only turns the overall volume down when the peak exceeds `-0.1 dB`, keeping the natural sound and dynamics completely distortion-free. | Preventing clipping cleanly without altering tone. |

### Mixer Controls

* **Drag fader**: Adjust volume between `-60.0 dB` and `+12.0 dB`.
* **Double-click fader**: Reset volume to `0.0 dB`.
* **`M` (Mute) / `S` (Solo)**: Silence a track (or Master), or listen to only selected tracks.
* **`▶` / `⏸` / `■` / Loop / Seek bar**: Play and scrub through your mix in real time.
* **`Reset 0 dB`**: Resets all faders and Mute/Solo buttons (keeps your Loop setting).
* **`EST` badge**: Shows that you tweaked the mixer since the last run. Re-run the workflow to save those changes to the output.

### Notes

* Temporary preview audio is saved in ComfyUI's `temp/mam8_preview/` folder and automatically cleaned up the next time you run the node.
* If no audio is connected, the node safely outputs a short silent clip instead of throwing an error.

### License

MIT License

---

<a id="日本語"></a>

## 日本語

<img width="1696" height="1326" alt="スクリーンショット 2026-12-29 16 27" src="https://github.com/user-attachments/assets/576ecb35-37d5-4fe2-a175-6f5e850ffb5b" />

ComfyUI で使える、DAW コンソール風の **8チャンネル＋マスター オーディオミキサー** ノードです。見やすいピークメーター、フェーダー、ミュート／ソロボタンに加え、ノード内で**リアルタイム試聴しながら音量調整**ができます。

### 主な機能

* **最大 8 トラックをミックス・連結**：`audio_1` 〜 `audio_8` に音声をつなぐだけで、音質（サンプルレート）やモノラル／ステレオの違い、長さの違いを自動で揃えて合成します。
* **3 つの合成モード（`mode`）**：
  * `mix`：すべてのトラックを重ねて再生します（短いトラックの後ろは無音になります）。
  * `mix_loop`：すべてのトラックを重ねて再生し、短いトラックは最長トラックの終わりまで自動で繰り返し再生します。
  * `concat`：接続されているトラックを順番につなげて 1 本にします。
* **直感的なミキサー画面**：
  * 色分けされた縦型 **PEAK メーター**（ピークホールド線・音割れ警告表示付き）。
  * 滑らかな縦型 **フェーダー**（`+12.0 dB` 〜 `-60.0 dB`）。ダブルクリックで `0.0 dB` に戻ります。
  * 各チャンネルの **ミュート (`M`)** ／ **ソロ (`S`)**、**MASTER ミュート (`M`)**、一括リセット（**Reset 0 dB**）ボタンを搭載。
  * 上部に設定をすっきりまとめた 2×2 レイアウト。
* **その場でリアルタイム試聴**：
  * ノード内の `▶`（再生／一時停止）・`■`（停止）・リピート・シークバーで、ワークフローを毎回実行し直さずにミックスを聴きながら調整できます。
  * 再生中にフェーダー・`M`／`S`・リミッターを切り替えると、即座に音へ反映されます。
* **音割れ対策（リミッター）**：`none` / `hard_clip` / `soft_clip` / `normalize` の 4 種類から選べます。詳しくは [リミッターモードの違い](#limiter-modes-ja) をご覧ください。

### インストール方法

追加のライブラリは不要で、標準の ComfyUI のまま動作します。

#### 方法 1：ComfyUI Manager からインストール（おすすめ）

1. ComfyUI を開き、**Manager** → **Custom Nodes Manager** を開きます。
2. 検索欄に **`Multi Audio Mixer (8-Slot)`**（または **`trance-supura`**）と入力します。
3. 表示された **Multi Audio Mixer (8-Slot)** の **Install** をクリックし、完了まで待ちます。
4. **ComfyUI を再起動**し、ブラウザを再読み込みします。

> **補足：** 検索結果に出てこない場合は、Manager のノード一覧を更新してから再度検索してください。**Install via Git URL** が使える環境では、以下の URL からも導入できます： `https://github.com/trancesupura/comfyui-multi-audio-mixer.git`

#### 方法 2：手動インストール（Git Clone）

```bash
cd ComfyUI/custom_nodes
git clone https://github.com/trancesupura/comfyui-multi-audio-mixer.git
```

配置後、ComfyUI を再起動してください。

### 使い方

1. `audio` カテゴリから **Multi Audio Mixer (8-Slot)** を追加します。
2. `audio_1` 〜 `audio_8` に 1〜8 個の音声をつなぎます（**Multi Audio Loader (8-Slot)** と組み合わせる場合は `empty_slot_mode = none` がおすすめです）。
3. **まず 1 回ワークフローを実行**します。音声がミキサーに読み込まれ、`▶` ボタンで試聴できるようになります。
4. `▶` で再生しながら、フェーダー・`M`／`S`・`limiter_mode` で音量バランスを整えます。
   * 前回の実行後に設定を変えると **`EST`** バッジが点灯します。「まだ次のノードへ反映されていない調整がある」という目印です。
5. バランスが決まったら **もう 1 回ワークフローを実行**すると、調整後の音声が下流のノードへ出力され、`EST` バッジが消えます。

### 設定一覧

#### 入力

| 設定名 | 選択肢 / 範囲 | 初期値 | 説明 |
| :--- | :--- | :--- | :--- |
| `audio_1` 〜 `audio_8` | `AUDIO`（任意） | — | 最大 8 トラックの音声入力。未接続のスロットは自動でスキップされます。 |
| `mode` | `mix` / `mix_loop` / `concat` | `mix` | 音声のまとめ方（重ねて再生／短い音をループして重ねる／順番に連結）。 |
| `output_sample_rate` | `0` 〜 `192000` (Hz) | `0` | 出力する音質（サンプルレート）。`0` にすると、接続された音声の中で最も高い音質へ自動で揃えます。 |
| `channel_mode` | `auto` / `stereo` / `mono` | `auto` | モノラル／ステレオの設定。`auto` の場合、ステレオが 1 つでも含まれていればステレオで出力します。 |
| `limiter_mode` | `none` / `hard_clip` / `soft_clip` / `normalize` | `none` | 音量が大きすぎるときの音割れ対策。詳しくは下の [リミッターモードの違い](#limiter-modes-ja) をご覧ください。 |

#### 出力

| 出力名 | 種類 | 説明 |
| :--- | :--- | :--- |
| `audio` | `AUDIO` | ミックスまたは連結後の音声データ（ComfyUI 標準の `AUDIO` 形式。モノラル／ステレオやサンプルレートは自動統一済み）。 |

<a id="limiter-modes-ja"></a>

### リミッターモードの違い（`limiter_mode`）

音を混ぜた結果、音量が大きくなりすぎたとき（`0 dB` 超え）の処理方法です。

| モード | 音の特徴・挙動 | おすすめの用途 |
| :--- | :--- | :--- |
| `none` | 何もしません（そのまま出力します）。 | 後ろのノードや別の編集ソフトで音量調整する場合。 |
| `hard_clip` | `0 dB` を超えた部分だけをスパッと切り捨てます。`0 dB` 未満の音は変わりませんが、大きく超えると硬い歪みが出ます。 | 普段の音質を変えず、ごく一瞬の飛び出した音だけ止めたいとき。 |
| `soft_clip` | 大きすぎる音を滑らかに丸め込み、`hard_clip` より耳当たりよく抑えます（`0 dB` 未満の音も少しだけ圧縮されます）。 | 迫力を残しつつ、自然な温かみを加えてピークを抑えたいとき。 |
| `normalize` | 全体の最大音量が `-0.1 dB` を超えているときだけ、曲全体の音量を均等に下げて収めます。歪みや音質の変化がありません。 | 歪ませずに、元のダイナミクスを保ったまま音割れを防ぎたいとき。 |

### ミキサー画面の操作

* **フェーダーをドラッグ**：`-60.0 dB` 〜 `+12.0 dB` で音量を調整します。
* **フェーダーをダブルクリック**：`0.0 dB` にリセットします。
* **`M`（ミュート）／ `S`（ソロ）**：特定のチャンネル（または MASTER）を消音したり、選んだトラックだけ聴いたりできます。
* **`▶` / `⏸` / `■` / リピート / シークバー**：その場でミックスを再生・頭出しできます。
* **`Reset 0 dB`**：すべてのフェーダーとミュート／ソロを初期状態に戻します（リピート設定はそのまま）。
* **`EST` バッジ**：前回実行後に設定を変更したことを示します。出力へ反映するにはワークフローを再実行してください。

### 補足

* 試聴用の一時ファイルは ComfyUI の `temp/mam8_preview/` フォルダに保存され、再実行時に古いファイルは自動で削除されます。
* 音声を 1 つもつないでいない場合は、エラーにせず短い無音を出力します。

### ライセンス

MIT License

# 白噪音素材来源（CC0 / 公有领域）

自习室与首页白噪音使用的全部录音均为 **CC0 1.0**（公有领域贡献），可免费商用、可修改、无需署名。
这里仍记录来源，方便日后替换或核对授权。

## 循环录音

来源：[sleep-sounds-library](https://github.com/xdevsoft0/sleep-sounds-library)（作者 Sleep Sounds）
CDN 基址：`https://cdn.jsdelivr.net/gh/xdevsoft0/sleep-sounds-library@main/sounds/`
原始格式为 48 kHz 立体声 Ogg Opus 无缝循环；本项目用 ffmpeg 转成 48 kHz 立体声 AAC `.m4a`（96 kbps，`+faststart`），
时长不变（解码后为整秒），以保证 Chrome / Edge / Safari / Firefox 都能解码循环。

| 本地文件 | 原始文件（`sounds/…`） | 片段时长 | 授权（manifest） |
| --- | --- | --- | --- |
| `rain.m4a` | `rain/rain_light.opus`（Light Rain） | 20s | CC0-1.0 |
| `forest-birds.m4a` | `nature/birds.opus`（Birdsong） | 24s | CC0-1.0 |
| `forest-wind.m4a` | `nature/wind.opus`（Wind） | 24s | CC0-1.0 |
| `library-room.m4a` | `home/fan.opus`（Box Fan，作阅览室底噪） | 10s | CC0-1.0 |
| `campfire.m4a` | `nature/campfire.opus`（Campfire） | 20s | CC0-1.0 |
| `stream.m4a` | `water/stream.opus`（Brook） | 20s | CC0-1.0 |

## 翻书声（一次性短音效，随机播放）

作者 qubodup（Iwan Gabovitch），CC0 1.0，Freesound 预览音质（mp3，约 0.63s）：

- `page-turn-1.mp3`：https://freesound.org/people/qubodup/sounds/442857/ （Page Turn）
- `page-turn-2.mp3`：https://freesound.org/people/qubodup/sounds/442858/ （Page Flip）

## 使用方式（`src/services/ambientService.ts`）

- `rain` 窗外细雨：`rain.m4a`
- `forest` 林间鸟鸣：`forest-birds.m4a` + `forest-wind.m4a`
- `pages` 翻书声：`library-room.m4a` 低音量底噪 + 随机间隔（3.6–7.8s）播放 `page-turn-1/2.mp3`
- `campfire` 炉火小屋：`campfire.m4a`
- `stream` 溪畔微风：`stream.m4a` + 少量 `forest-wind.m4a`

素材离线或解码失败时，`ambientService` 会退回一层很轻的合成粉噪底噪（不刺耳），不会打断专注计时。

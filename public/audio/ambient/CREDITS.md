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
| `library-room.m4a` | `home/fan.opus`（Box Fan，作书桌场景很轻的房间底噪） | 10s | CC0-1.0 |
| `campfire.m4a` | `nature/campfire.opus`（Campfire） | 20s | CC0-1.0 |
| `stream.m4a` | `water/stream.opus`（Brook） | 20s | CC0-1.0 |

## 书桌写字场景（一次性音效，按组随机排程）

以下录音均来自 Freesound，授权 CC0 1.0。原始为高音质 MP3 预览；本项目用 ffmpeg
统一处理为 48 kHz 立体声 AAC `.m4a`（96 kbps，`+faststart`），短音效首尾加了极短淡入淡出，
并按实测响度做了静态增益校准（写字声三条约 -27 dBFS，翻页/喝水/放杯峰值约 -3 dBFS）。
若某条加载失败，该组会退回到能加载成功的其余录音。

### 写字声 `write-1/2/3.m4a`

| 本地文件 | 原始录音 | 作者 | 链接 |
| --- | --- | --- | --- |
| `write-1.m4a` | Writing with Fountain Pen Nib（52.7s） | black_trillium | https://freesound.org/people/black_trillium/sounds/397282/ |
| `write-2.m4a` | Stereo Recording of Pen Writing .wav（61.5s，+1.0 dB 增益对齐） | madic536 | https://freesound.org/people/madic536/sounds/537117/ |
| `write-3.m4a` | Pen Writing on Paper（28.5s，-7.5 dB 衰减对齐） | deleted_user_7146007 | https://freesound.org/people/deleted_user_7146007/sounds/383866/ |

### 翻页声 `page-1/2/3/4.m4a`

| 本地文件 | 原始录音 | 作者 | 链接 |
| --- | --- | --- | --- |
| `page-1.m4a` | Turning a page in a book（2.4s，棚内近录单次翻页） | pierreluclandry | https://freesound.org/people/pierreluclandry/sounds/840192/ |
| `page-2.m4a` | Book Turn Page 1.wav（1.0s） | esperri | https://freesound.org/people/esperri/sounds/119126/ |
| `page-3.m4a` | Book Turn Page 2.wav（1.0s） | esperri | https://freesound.org/people/esperri/sounds/119127/ |
| `page-4.m4a` | Quiet Page Turn - 8（0.5s） | SpaceJoe | https://freesound.org/people/SpaceJoe/sounds/484968/ |

### 喝一口水 `sip-1/2/3.m4a`

| 本地文件 | 原始录音 | 作者 | 链接 |
| --- | --- | --- | --- |
| `sip-1.m4a` | Taking a sip（4.9s） | giddster | https://freesound.org/people/giddster/sounds/336542/ |
| `sip-2.m4a` | Drink Sip and Swallow（2.5s） | OwlStorm | https://freesound.org/people/OwlStorm/sounds/320139/ |
| `sip-3.m4a` | Drinking Tea（3.1s） | RyanKingArt | https://freesound.org/people/RyanKingArt/sounds/613616/ |

### 把杯子轻轻放回桌面 `cup-1/2.m4a`

| 本地文件 | 原始录音 | 作者 | 链接 |
| --- | --- | --- | --- |
| `cup-1.m4a` | putting down a mug on a table.wav（0.9s） | squidge316 | https://freesound.org/people/squidge316/sounds/404922/ |
| `cup-2.m4a` | Cup_Sit_1.wav（0.7s，木桌上的水杯） | flamingostrich | https://freesound.org/people/flamingostrich/sounds/584996/ |

## 使用方式（`src/services/ambientService.ts`）

- `rain` 窗外细雨：`rain.m4a`
- `forest` 林间鸟鸣：`forest-birds.m4a` + `forest-wind.m4a`
- `pages` 书桌写字：`library-room.m4a` 很低音量底噪 + 三组独立排程的一次性音效：
  - 写字 `write-1/2/3.m4a`：三遍轮换，放完后隔 5–12 秒接着写；
  - 翻页 `page-1/2/3/4.m4a`：每 22–58 秒翻一次；
  - 喝水 `sip-1/2/3.m4a`：每 75–170 秒一次，0.7–1.8 秒后接 `cup-1/2.m4a` 放杯声。
- `campfire` 炉火小屋：`campfire.m4a`
- `stream` 溪畔微风：`stream.m4a` + 少量 `forest-wind.m4a`

素材离线或解码失败时，`ambientService` 会退回一层很轻的合成粉噪底噪（不刺耳），不会打断专注计时。

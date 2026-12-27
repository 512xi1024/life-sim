# LIFE / SIM · 我的生活空间

一个把日常任务、生活瞬间、长期项目、收藏品与个人房间安放在一起的 **游戏化个人生活管理 Web 应用**。  
它没有分数、等级、排行榜，也没有失败惩罚：完成一件小事、记录一次真实经历、探索项目地图上的节点，都会自然地留下可被收藏和摆放的纪念品。

> **产品理念 · 主题契合「爱自己」**
> 把自己当成朋友对待。如果朋友想开始读书却一直在刷手机，我不会催她「你要自律」，我会陪她翻开第一页。LIFE / SIM 的番茄钟、收藏品和小女巫日志做的正是这件事——不是监督你，是陪着你。

- 纯前端、纯本地：所有数据与图片 Blob 只保存在当前浏览器的 **IndexedDB** 中，没有账号、后端或上传接口。
- 移动横屏优先：首页是铺满画面的 16:9 小屋场景与左侧异形色块菜单；其余页面横屏为左侧竖排导航，竖屏或窄屏自动切换为底部标签栏；桌面端放宽内容容器。
- 完整备份：随时导出 `ZIP`（`backup.json` + `files/`），导入前先校验并预览，确认后在单事务内整体覆盖，失败自动回滚。

---

## 1. 快速开始

环境要求：**Node.js 20 LTS 或更高版本**（Vite 6 / TypeScript 5.8 / React 19）。

```bash
# 安装依赖（package-lock.json 已锁定版本）
npm install

# 启动开发服务器（默认 http://localhost:5173，已开启 host: true 便于手机同一局域网访问）
npm run dev

# 类型检查（应用代码）
npm run typecheck

# 运行全部单元测试（Vitest + fake-indexeddb，共 10 个文件 52 条）
npm test

# 生产构建（tsc -b && vite build，产物在 dist/）
npm run build

# 本地预览生产构建（http://localhost:4173）
npm run preview
```

> 手机横屏体验：确保手机与电脑处于同一 Wi-Fi，访问终端输出的 `Network` 地址（如 `http://192.168.x.x:5173`）。  
> 如浏览器隐私模式完全禁止 IndexedDB，应用启动时会给出明确错误与重试按钮。

### 环境变量

复制 `.env.example` 为 `.env.local`（可选，不配置也有默认值）：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `VITE_DATA_MODE` | `local` | 数据模式标记，仅用于设置页展示（如 `local · 无后端`）。当前版本没有网络请求或后端服务，请保持 `local`。 |

所有 `VITE_*` 变量都会在构建时写入前端产物，请勿在其中放置密钥。

---

## 2. 功能总览

| 模块 | 路由 | 你能做什么 |
| --- | --- | --- |
| 我的小屋（首页） | `/` | 游戏化主场景：房间铺满画面，昼夜光影随真实时间变化；左侧木牌菜单（今日任务、线上自习室、随笔手账、魔女日记、长期项目、生活瞬间、收藏图鉴、照片墙、打扮伙伴、好友拜访），菜单可按住拖拽排序；「今日任务」可展开小窗直接完成任务；点击房间里的笔记本、照片墙、展示柜、书桌等物品会以书页/拍立得/展示柜浮层交互；右上角是个人档案入口与小魔女问候+励志话语，右下角为布置房间/记录瞬间图标；点击带虚线框的展示位摆放/更换/取回收藏品；**首页角色立绘与「打扮伙伴」共用同一套造型，换装后首页同步更新，初始默认造型即首页女巫立绘** |
| 线上自习室 | `/study` | 自习大厅（三间主题房间、AI 同窗、房间号加入或新建）；番茄钟专注可绑定今日任务或自由专注，完成后按规则发放奖励；切换白噪音/环境音、给同窗应援、查看今日专注记录 |
| 换装 | `/dressup` | 用任务/专注掉落解锁的头饰、服装等部件为角色换装，保存专属形象（与首页角色立绘实时同步；初始默认造型为星紫侧马尾·异色瞳·麦穗田园装，花饰麻花辫也始终可用） |
| 日常任务 | `/daily` | 按日期查看任务、新建/编辑/删除、完成任务（可重新打开，记录完成历史）、随时任务、按项目/分类筛选、管理重复任务模板；自定义任务可从系统奖励套装（林间羽伴/四季花房/口袋星图/时光收藏卡）中选择奖励 |
| 长期项目 | `/projects`、`/projects/:id` | 新建项目、编辑信息、暂停/恢复/归档/删除、绑定奖励套装；在可平移缩放的节点地图上添加、拖拽、连线、标记节点为已探索（键盘聚焦节点后方向键微调、Shift 加速）；节点清单同步操作 |
| 生活瞬间 | `/moments`、`/moments/:id` | 记录标题、正文、发生时间、心情、地点、标签、关联项目与最多 9 张图片；时间轴浏览、按项目/标签/日期范围筛选、编辑、删除、图片查看器 |
| 收藏图鉴 | `/collection`、`/collection/:id` | 以剪影展示未获得、以完整插画展示已获得；查看解锁条件与来源；把已拥有收藏品摆进房间、写个人故事、移除收藏记录；含奖励套装收藏品与专注掉落的家具 |
| 好友（模拟） | `/friends`、`/friends/:id` | 内置 3 位模拟好友，也可添加、编辑、删除自己的本地好友（昵称/头像 emoji 与配色/状态/简介/兴趣标签）；只读参观好友房间与挑战进度；留言（只能删除自己的）；收下好友赠送的友谊纪念品；向好友赠送友谊类纪念品 |
| 个人档案 | `/profile` | 昵称、简介、兴趣标签、头像上传/更换/移除；生活统计；按年份生成年度回顾（瞬间、热门标签、心情分布、完成任务、新获收藏、归档项目） |
| 设置与备份 | `/settings` | 导出 ZIP 备份；选择 ZIP 导入 → 校验预览 → 二次确认 → 整体覆盖；切换「减少动效」与「音效」（默认开启）；查看本地数据概况 |
| 新手引导 | 首次启动 | 开场故事（女巫临时住所坏掉，需要靠自律积攒能量/熬制魔药来修复）与功能引导，可跳过或继续，完成后进入首页 |
| 桌面宠物 | 全局 | 可召唤的小宠物陪伴（随专注/任务状态互动），首页等沉浸页面按响应式规则显示或隐藏 |

首页场景内还包含以浮层形式打开的模块：**随笔手账**（笔记本，书页式翻阅）、**魔女日记**（角色日志）、**照片墙**（拍立得墙，可挂用户上传的瞬间照片）、**布置房间**（家具/收藏品摆放展示柜）。

### 核心闭环

1. 在「日常任务」创建并完成任务（标题等满足条件可触发解锁）。
2. 在「生活瞬间」记录真实经历（可配图、标签、心情、关联项目），触发基于瞬间数量/标签的解锁。
3. 在「项目地图」探索节点、归档项目，触发节点数量/归档类解锁。
4. 解锁后弹出新收藏品入库提示，可在提示里直接「摆进房间」，或之后到「收藏图鉴」选择展示位。
5. 在首页房间中查看摆放效果；友情纪念品通过好友留言「收下」或「赠送」获得。

---

## 3. 技术栈与目录结构

- **React 19 + TypeScript 5.8 + Vite 6**
- **Tailwind CSS 4**（`@tailwindcss/vite`，设计变量与组件类集中在 `src/index.css`）
- **Zustand 5**（界面/页面状态）、**Dexie 4**（IndexedDB）、**Zod 3**（运行时校验）
- **framer-motion 12**（动效，支持减少动效）、**lucide-react**（图标）
- **fflate**（ZIP 读写）、**date-fns 4**（日期）、**react-router-dom 7**
- **three.js**（仅 `/lab/room3d` 3D 实验页按需懒加载）
- 测试：**Vitest 3 + fake-indexeddb**

```text
D:\paipai
├─ index.html                  # 入口 HTML（含内联 SVG favicon）
├─ vite.config.ts              # Vite + Vitest 配置
├─ tsconfig*.json
├─ vercel.json / public/_redirects   # SPA 路由回退部署配置
├─ public/_redirects           # 构建时复制到 dist/_redirects
├─ .env.example
└─ src
   ├─ main.tsx / App.tsx       # 启动引导、路由、全局浮层、错误边界
   ├─ config.ts                # 应用名/版本/数据模式
   ├─ index.css                # 设计令牌、组件样式、响应式与减少动效
   ├─ types/                   # domain.ts（唯一数据契约）、常量与标签映射
   ├─ domain/                  # 纯领域逻辑：错误码、ID、日期、Zod 规则、事件、房间场景、解锁文案、奖励套装
   ├─ assets/artwork.ts        # 自绘 SVG 插画（家具、房间背景、收藏品、封面）
   ├─ infra/
   │   ├─ db.ts                # LifeSimDB（Dexie）表结构与版本（当前 v3）
   │   ├─ seed.ts / seedData.ts# 启动初始化：内置模板/规则/好友/示例项目/默认档案
   │   ├─ imageStorage.ts      # 图片校验、压缩、写入 files 表
   │   └─ repositories/        # Repository：只做 IndexedDB 存取
   ├─ services/                # 应用服务层：业务规则、事务、事件、备份、专注/自习室/手账/日记/换装等（19 个 service）
   ├─ stores/                  # Zustand：useUIStore/useUserStore/useTaskStore/useProjectStore/useMomentStore/useCollectionStore/useRoomStore/useFriendStore/useAvatarStore/usePresenceStore（10 个）
   ├─ components/              # common / layout / home / room / collection / tasks / moments / projects / study / avatar / pet / onboarding / room3d
   ├─ hooks/                   # useFileUrl（Blob→ObjectURL）、useFocusTrap（弹窗焦点陷阱与归还）、useDragSort（首页菜单拖拽排序）
   ├─ pages/                   # 15 个页面（只负责编排与渲染，不写复杂业务逻辑）
   └─ test/                    # 测试初始化与辅助函数
```

> 页面为 `HomePage / DailyPage / ProjectsPage / ProjectDetailPage / MomentsPage / MomentDetailPage / CollectionPage / CollectionDetailPage / FriendsPage / FriendDetailPage / ProfilePage / SettingsPage / StudyRoomPage / DressUpPage / lab/Room3DLab`。随笔手账、魔女日记、照片墙以首页场景浮层组件实现（`src/components/room/`），不占独立路由；`public/ui/` 下为首页/主题美术资源。

### 分层约定

`Presentation（pages/components/stores） → Application Services（src/services） → Domain（src/domain、src/types） → Infrastructure（src/infra）`

- 页面不直接操作数据库，也不包含复杂业务规则；通过 Store 或 Service 获取/修改数据。
- Service 不吞错误：统一抛出 `AppError`（`src/domain/errors.ts`），错误码包括 `VALIDATION_ERROR`、`NOT_FOUND`、`CONFLICT`、`UNSUPPORTED_FILE_TYPE`、`FILE_TOO_LARGE`、`BACKUP_INVALID`、`BACKUP_VERSION_UNSUPPORTED`、`STORAGE_ERROR` 等；界面根据错误给出中文提示。
- Repository 只做表级读写；所有多表写操作都在 Service 的 Dexie 事务中完成，事务范围显式包含本次读写的全部表。
- 解锁逻辑集中在独立的 `unlockService`，通过事件总线（`task.completed`、`moment.created`、`project.node.explored`、`project.archived`）触发，不依赖具体页面。

---

## 4. 数据结构（IndexedDB）

数据库名 `life-sim`，当前 `DB_VERSION = 3`（`src/types/domain.ts` / `src/infra/db.ts`），共 **22 张业务表**（见 `BUSINESS_TABLES`）。升级时只追加 `db.version(n+1).stores(...).upgrade(...)`，不删除重建：

- **v2**：新增 `notes` 表（随笔手账），`tasks` / `taskTemplates` 增加 `rewardSetId` 索引（奖励套装）。
- **v3**：新增 `focusSessions` 表（真实走完倒计时的番茄钟专注记录，任务系收藏品解锁与掉落只认这张表）。

| 表 | 主键 / 索引 | 说明 |
| --- | --- | --- |
| `tasks` | `id`；索引 `dueDate,status,projectId,templateId,category,rewardSetId` | 任务，`status` 为 `pending/completed`，可重新打开；`dueDate` 为空表示随时任务；`rewardSetId` 绑定奖励套装 |
| `taskLogs` | `id`；索引 `taskId,createdAt` | 任务完成/重新打开历史（`completed` / `reopened`） |
| `taskTemplates` | `id` | 重复任务模板：标题、分类、项目、重复规则、开始日期 |
| `taskOccurrences` | `id`；唯一 `&[templateId+date]`；索引 `templateId,taskId,date` | 模板在某天只生成一个实例的映射；单条实例被删除后保留 `taskId: ""` 墓碑，避免重复生成 |
| `projects` | `id`；索引 `status,createdAt` | 长期项目；状态 `active/paused/archived` |
| `projectNodes` | `id`；索引 `projectId,status` | 地图节点：类型 `start/explore/experience/work/reflection`，状态 `unexplored/explored`，坐标在地图逻辑坐标系 `2000×1200` 中 |
| `projectNodeLinks` | `id`；索引 `sourceNodeId,targetNodeId` | 节点之间的连线 |
| `moments` | `id`；索引 `createdAt` | 生活瞬间：标题、正文、心情、地点、发生时间（`createdAt`） |
| `momentImages` | `id`；索引 `momentId,fileId,sortOrder` | 瞬间与图片文件的有序关联，每条瞬间最多 9 张 |
| `files` | `id`；索引 `createdAt` | 图片 Blob 单独存放：`name,type,size,blob,createdAt` |
| `tags` | `id`；唯一 `&name` | 标签字典 |
| `momentTags` | 复合主键 `[momentId+tagId]`；索引 `momentId,tagId` | 瞬间-标签关联 |
| `momentProjects` | 复合主键 `[momentId+projectId]`；索引 `momentId,projectId` | 瞬间-项目关联 |
| `collectibleTemplates` | `id`；索引 `category` | 收藏品模板：名称、分类、描述、插画、剪影、可摆放展示位类型 `displaySlots` |
| `userCollectibles` | `id`；唯一 `&templateId`；索引 `ruleId,sourceId,obtainedAt` | 用户已拥有的收藏品；`&templateId` 保证同一模板只能入库一次（幂等） |
| `unlockRules` | `id`；索引 `collectibleTemplateId,type` | 解锁规则：类型、目标值、过滤条件、`enabled` |
| `roomItems` | `id`；唯一 `&slotId`、唯一 `&collectibleId` | 房间摆放：一个展示位最多一件，一件收藏品最多占一个展示位 |
| `settings` | `key` | 设置键值（初始化标记、减少动效偏好、用户偏好等） |
| `friends` | `id` | 模拟好友资料、只读房间陈设、挑战进度 |
| `messages` | `id`；索引 `friendId,createdAt` | 好友留言 / 模拟赠礼记录（`giftTemplateId`、`giftClaimed`） |
| `notes` | `id`；索引 `createdAt` | 随笔手账：标题、正文、时间、置顶等 |
| `focusSessions` | `id`；索引 `taskId,endedAt` | 番茄钟专注会话：开始/结束时间、时长、关联任务/项目、是否完成、奖励发放状态 |

**初始化（`initializeDatabase`，幂等）**：补齐内置收藏品模板与规则；仅在首次使用时写入模拟好友、种子留言、示例项目「我的第一个长期项目」（含 3 个节点、2 条连线）和默认档案；已有用户数据不会被覆盖。

**图片处理**：仅接受 `image/jpeg`、`image/png`、`image/webp`，单张 ≤ 10MB，单条瞬间 ≤ 9 张。超过 1.5MB 的图片会在浏览器内尝试缩放（最长边 1600px）并压缩（PNG→PNG，其余→WebP，质量 0.85），压缩失败或未变小时保留原图；大于 10MB 的图片拒绝导入。删除瞬间/替换图片时会回收不再被任何记录引用的 `files` 记录；替换头像时删除旧头像文件。ObjectURL 在读取 hook 中按需创建并回收。

---

## 5. 收藏品、解锁规则与房间场景

### 5.1 内置收藏品与规则

内置 **38 个收藏品模板**（基础 16 个：日常 3、兴趣 3、回忆 3、友谊 3、特别 4；奖励套装 16 个：林间羽伴/四季花房/口袋星图/时光收藏卡；专注掉落家具 6 个）与 13 条自动解锁规则，定义在 `src/infra/seedData.ts`。任务与长期项目的奖励从 `src/domain/rewardSets.ts` 的 4 个套装中发放：

| 收藏品 | 分类 | 可摆放位类型 | 解锁条件 |
| --- | --- | --- | --- |
| 晨间马克杯 `c_mug` | 日常 | 书桌/书架 | 累计完成 3 次任务（`task_completion_count`） |
| 阅读台灯 `c_lamp` | 日常 | 书桌 | 完成标题包含「阅读」的任务 3 次（`task_specific_completion_count` + 关键词） |
| 舒展绿植 `c_plant` | 日常 | 地面/书桌/窗台 | 完成健康分类任务 5 次 |
| 观星望远镜 `c_telescope` | 兴趣 | 窗台/地面 | 完成学习分类任务 3 次 |
| 灵感画笔 `c_brush` | 兴趣 | 书桌/书架 | 完成创作分类任务 3 次 |
| 手绘地图 `c_map` | 兴趣 | 墙面 | 记录生活瞬间 2 条（`moment_count`） |
| 旧相机 `c_camera` | 回忆 | 书架/书桌 | 记录生活瞬间 3 条 |
| 电影票根 `c_ticket` | 回忆 | 墙面/书架 | 记录带「电影」标签的瞬间 1 条 |
| 拍立得相片 `c_polaroid` | 回忆 | 墙面/书架 | 记录生活瞬间 6 条 |
| 探险者指南针 `c_compass` | 特别 | 书架/书桌 | 累计探索 3 个项目节点（`project_node_count`） |
| 落成纪念碑 `c_monument` | 特别 | 地面/书架 | 归档 1 个项目（`project_archived`） |
| 星图卷轴 `c_scroll` | 特别 | 墙面/书架 | 累计探索 8 个项目节点 |
| 林间小屋模型 `c_cabin` | 特别 | 地面/书架 | 归档 2 个项目 |
| 友谊信封 `c_envelope` | 友谊 | 书桌/书架/墙面 | 无自动规则：收下小满的种子赠礼（或自己赠送给好友时首次入库） |
| 共享雨伞 `c_umbrella` | 友谊 | 地面 | 无自动规则：向好友赠送时首次入库 |
| 双人合照 `c_photo_duo` | 友谊 | 墙面/书架 | 无自动规则：向好友赠送时首次入库 |

**番茄钟掉落时长权重（2026-12-27，`src/domain/dropRate.ts`）**：单次专注时长以 25 分钟为中性基线（`t = 0`，50 分钟 `t = 1`，75 分钟及以上封顶 `t = 2`，12.5 分钟 `t = -0.5`）。`t` 越大：未拥有收藏品权重越高（未拥有 ×`1+0.9t`，已拥有 ÷`1+1.1t`）、更高品级权重越高（普通 ×`1/(1+0.35t)`，珍贵/限定/纪念逐级加成）、会触发概率的轨道（家具 25%、衣橱 35%）触发率越高（×`1+0.25t`，75 分钟封顶 1.5×）。**25 分钟时所有权重恰为 1，保持旧版行为**；长期项目按顺序必得未拥有的规则不经过该随机池。

规则引擎要点（`src/services/unlockService.ts`）：

- **独立**：只通过公开的事件订阅/发布方法触发，不直接依赖任务/瞬间/项目页面或 Store。
- **幂等**：`userCollectibles` 的 `&templateId` 唯一索引 + 入库前检查，同一模板即使事件重复投递也只会解锁一次。
- **支持事件**：`task.completed`（统计已完成任务，需带任务标题/分类快照）、`moment.created`（统计瞬间数量与标签）、`project.node.explored`、`project.archived`。删除/重新打开任务不会撤销已获得的收藏品。
- 解锁结果通过 `unlockService.subscribe()` 推送给 `useUIStore.pushUnlocked`，由 `UnlockOverlay` 顺序展示「新收藏品已入库」，可直接「摆进房间」。
- 移除收藏记录（`deleteCollectibleRecord`）会同时删除收藏与房间摆放，使该模板恢复为未获得剪影，之后再次满足规则时可以重新解锁；「从房间收回」只移除摆放，不删除收藏。
- 友谊类赠礼：收下好友礼物只可成功一次（重复收下抛 `CONFLICT`，非礼物留言抛 `NOT_FOUND`/`VALIDATION_ERROR`）；赠送只允许友谊类模板，首次赠送同时为自己入库，之后再次赠送只生成留言不重复入库。好友房间只是只读的模板引用（`slotId + templateId`）。
- 自定义好友（联机式演示）：`/friends` 的「添加好友」以**好友码**模拟联机流程——本机生成形如 `MW-7K3Q` 的好友码，可查找推荐旅人 / 任意 4 位好友码，约 1 秒后模拟「对方通过」并写入 `friends` 表（`custom: true`，可带 `friendCode`、`online` 与兴趣）；同一好友码重复添加抛 `CONFLICT`，自己的好友码会提示不能添加自己。昵称 trim 后 1–24 字，与现有好友重名（不区分大小写）抛 `CONFLICT`；头像是 1–8 字 emoji 与 `#RRGGBB` 配色，状态 ≤40 字（空则默认「今天也在慢慢生活」）、简介 ≤200 字、兴趣最多 8 个且每个 ≤16 字；添加时自动写入一条好友欢迎留言。好友详情页仍可「编辑资料」与「删除好友」（删除会在同一 Dexie 事务中删掉其全部留言，收藏品、展示柜与房间布置不受影响）；内置演示好友同样可编辑或删除，删除后不会自动恢复（重新初始化只在首次初始化时写入种子）。

### 5.2 房间场景

- 逻辑画布 **1920×1080**（16:9），`ROOM_SCENE`（`src/domain/scene.ts`）包含 6 个可交互家具层 + 1 个装饰层：`door`（好友拜访）、`desk`（今日任务）、`camera-wall`（生活瞬间）、`mirror-wall`（个人档案）、`bookshelf`（长期项目）、`showcase`（收藏图鉴），以及 `plant` 装饰。
- 7 个展示位（`slots`）：`wall_1` 墙面挂位、`shelf_1` 书架顶层、`shelf_2` 展示柜顶层、`desk_1` 书桌台面、`window_1` 窗台、`floor_1` 地面左侧、`floor_2` 地面右侧。每件收藏品模板的 `displaySlots` 声明可放入的展示位**类型**（`wall/shelf/desk/floor/window`）。
- 收藏品摆放数据不写在场景配置里，而是保存在 `roomItems` 表；`RoomScene` 接收已摆放列表并叠加到对应展示位上。`RoomScene` 也用于好友房间的只读参观（`mode="friend"`，只传模板引用）。
- 只有房间、项目地图、装饰/插画采用绝对定位；其余页面布局使用 Grid/Flex。展示位为可聚焦按钮，空位、已摆放、可替换均有明确可访问名称。

---

## 6. 备份格式与导入流程

### 6.1 ZIP 结构

```text
life-sim-backup-YYYY-MM-DD-HH-mm-ss.zip
├─ backup.json
└─ files/
   ├─ file_xxx            # 原始图片 Blob 字节
   └─ ...
```

`backup.json` 结构：

```jsonc
{
  "format": "life-sim-backup",
  "appVersion": "1.0.0",
  "dbVersion": 3,
  "exportedAt": "2026-12-25T11:41:25.000Z",
  "data": {
    "tasks": [], "taskLogs": [], "taskTemplates": [], "taskOccurrences": [],
    "projects": [], "projectNodes": [], "projectNodeLinks": [],
    "moments": [], "momentImages": [], "files": [
      { "id": "file_xxx", "name": "a.png", "type": "image/png", "size": 1234, "createdAt": "...", "path": "files/file_xxx" }
    ],
    "tags": [], "momentTags": [], "momentProjects": [],
    "collectibleTemplates": [], "userCollectibles": [], "unlockRules": [], "roomItems": [],
    "settings": [], "friends": [], "messages": [], "notes": [], "focusSessions": []
  }
}
```

- `data.files` 只保存元数据与 ZIP 内路径，实际图片在 `files/<id>`。
- 导出的 ZIP 使用 `fflate.zipSync(..., { level: 4 })` 压缩，文件名按 UTC 时间戳生成。

### 6.2 校验与导入

`inspectBackup`（只读，不修改数据）与 `importBackup` 共用 `parseBackupBytes` 校验：

1. 必须是可解压的 ZIP，且包含 `backup.json`，JSON 可解析。
2. `format === "life-sim-backup"`；`dbVersion` 不能高于当前应用支持的版本，否则抛 `BACKUP_VERSION_UNSUPPORTED`（提示升级应用）。**低于当前版本（v3）的旧备份可以导入**，但 `inspectBackup` 会在 warnings 中明确提示「备份来自旧版本、缺少后来新增的表（如 notes/focusSessions）导入后在本设备会为空、导入会替换本机数据」，提醒用户先导出当前备份。缺少表、记录字段类型/取值不合法、`roomItems` 缺必填字段等一律 `BACKUP_INVALID`。
3. `files` 索引中的每个 `files/<id>` 必须存在于 ZIP 中；大小不一致只给出 warning（按实际字节恢复）；ZIP 中未登记的额外文件会给出提示。
4. 引用完整性检查：指向未知展示位或不存在收藏品的房间摆放会在预览中被过滤并计入 warning。
5. 设置页展示 `BackupSummary`：版本、导出时间、各表条数、图片数量与总大小、warnings，由用户二次确认后才调用 `importBackup`。
6. `importBackup` 在**单个 Dexie 事务**中清空全部 22 张业务表并写入备份内容（`files` 由 ZIP 中的真实字节重建 Blob，`size` 以实际字节为准），任何一步失败整事务回滚，原数据保持不变，并抛出 `STORAGE_ERROR`「导入失败，已回滚…」。成功后重新执行幂等的 `initializeDatabase()` 补齐内置模板/好友（不产生重复）。
7. 导入是**整体覆盖**，当前设备上的数据会被备份内容替换；建议先导出当前备份。备份仅包含 IndexedDB 业务数据与图片，不包含浏览器缓存等其他内容。

---

## 7. 界面、响应式与可访问性

- **色板**：纸色 `#F5EBDD`、鼠尾草绿 `#A8B99D`、陶土橘 `#D8A68B`、墨色 `#65574D`、森林绿 `#6C7864`，由 `src/index.css` 的 CSS 变量驱动。
- **移动横屏优先**：`AppLayout` 使用 `100dvh` 高度与安全区变量（`--safe-top/right/bottom/left` 来自 `env(safe-area-inset-*)`）。横屏显示左侧竖排导航 + 主内容；`@media (orientation: portrait), (max-width: 700px)` 下导航变为底部标签栏；`max-height: 420px` 的横屏小屏进一步压缩间距；桌面端放宽内容最大宽度。
- **触控目标**：按钮、导航项、标签、展示位等可交互元素最小高度/宽度 ≥ 44px。
- **房间 / 地图**：房间基于 16:9 容器与百分比坐标；项目地图用 SVG 视图 `viewBox="0 0 2000 1200"` 实现拖拽平移、滚轮/按钮缩放（1×–3×）、节点拖拽后自动保存坐标，并提供「重置地图视图」；节点获得键盘焦点后可用方向键移动（步长 24，按住 Shift 为 80），Enter/空格查看详情，地图 aria-label 与页面提示均写明键盘操作。
- **动效与减少动效**：framer-motion 负责弹窗、提示、解锁浮层动效；设置页可切换「减少动效」（写入 `settings` 并同步到 `<html data-reduce-motion>`），同时 CSS 也响应系统级 `prefers-reduced-motion: reduce`，关闭过渡与动画。
- **键盘与读屏**：`useFocusTrap` 为所有弹窗/抽屉/浮层（Modal、Drawer、ImageViewer、OnboardingStory、UnlockOverlay、RoomOverlay，以及基于 Modal 的 ConfirmDialog）提供焦点陷阱：打开时聚焦首个可聚焦元素，Tab 在弹窗内循环，Escape 只由最上层浮层响应，关闭后焦点归还触发元素；展示位、节点、收藏卡片均为语义按钮，带 `aria-label`；Toast 使用 `role="status"` / `role="alert"`；图片有 `alt` 或装饰性 `aria-hidden`。

---

## 8. 测试

测试位于 `src/services/*.test.ts`，使用 `fake-indexeddb` 为每个用例创建全新数据库，覆盖 Service 层业务规则与真实 Dexie 事务（包含事务范围与唯一索引约束）：

| 测试文件 | 用例数 | 覆盖内容 |
| --- | --- | --- |
| `taskService.test.ts` | 9 | 任务 CRUD、完成/重新打开与历史、筛选、重复模板生成幂等、删除单个重复实例保留墓碑、编辑/删除模板对未完成实例的协调、项目删除后解除关联、番茄钟专注完成解锁收藏品（直接划掉不解锁、重开待验证） |
| `projectService.test.ts` | 4 | 项目状态流转（暂停/恢复/归档及冲突）、节点与连线、地图坐标保存、归档项目与节点删除、点亮节点/归档解锁 |
| `momentService.test.ts` | 6 | 瞬间创建/更新/删除、标签去重、图片上传校验（格式/大小）与 ≤9 张限制、删除或替换图片时回收未引用文件、空内容校验、瞬间解锁规则 |
| `collectionRoom.test.ts` | 5 | 解锁规则幂等与计数、收藏品入库唯一性、展示位类型校验与占位冲突、移动/收回摆放、删除收藏记录 |
| `friendProfile.test.ts` | 9 | 好友/留言读取、礼物只能收下一次、赠送仅限友谊类且首次入库、删除自己的留言限制、自定义好友的添加/校验/重名/默认状态/编辑、删除好友级联删除留言且不影响收藏与房间；档案校验与兴趣清理、头像替换/移除清理旧文件、统计与年度回顾 |
| `exportService.test.ts` | 5 | 导出 ZIP 结构、检查只读、导入完整恢复（含 Blob 字节、任务历史、房间摆放、档案）、损坏/缺字段/高版本/缺图片备份被拒绝且不改动数据、无效摆放 warning、导入失败整事务回滚、空数据往返 |
| `rewardService.test.ts` | 5 | 日常任务从套装随机抽取（已拥有通知 duplicate）、长期项目点亮节点按顺序发放下一件未拥有收藏品并跳过已拥有、修改/清空项目奖励套装、单次专注越久越容易抽到未拥有与更高品级收藏品（未传 ownedIds 时保持旧版权重） |
| `dropRate.test.ts` | 6 | 专注时长因子 25 分钟为基线且夹在 [-0.5, 2]、品级权重随时长偏移（普通↓ 珍贵/限定/纪念↑，25 分钟全为 1）、衣橱稀有度权重、未拥有↑且已拥有↓、有概率轨道 25%→37.5% / 35%→52.5%、加权抽取确定性 |
| `furnitureService.test.ts` | 4 | 专注完成按概率掉落未拥有家具并记录来源任务与专注会话、未中概率不掉落、单次专注越久越容易触发（25 分钟基线 25%、75 分钟 37.5%）、全部集齐后返回 null |
| `wardrobeService.test.ts` | 11 | 换装掉落概率未触发/触发入袋、重复掉落只通知不重复入袋、pickRoll 确定性选取、单次专注越久越容易出未拥有与限定部件、掷骰触发概率随时长提升、部件解锁判断、掉落池与 avatarArt 部件清单一致（仅美术版、旧 Q 版已移除） |
| `completionReward.test.ts` | 2 | 掉落至多 5 件高品质未拥有收藏品（套装方向优先、不重复）、点亮最后一个节点自动发放通关奖励（端到端） |

最近一次本地结果（Node 20+，Windows；2026-12-27 衣橱仅保留美术版部件）：

```text
Test Files  11 passed (11)
     Tests  67 passed (67)
```

类型检查与生产构建：

```text
npx tsc -p tsconfig.app.json --noEmit   # 通过
npx tsc -p tsconfig.node.json --noEmit  # 通过
npm run build                           # 通过；产物 dist/index.html + CSS + JS
```

> 说明：`tsconfig.app.json` 排除了 `src/**/*.test.ts` 与 `src/test`，测试文件由 Vitest 在运行时转译。已做路由级代码分割（`React.lazy` + `Suspense`）与 vendor 分包（react-vendor / data / framer / icons / three），主包约 147kB（gzip ~45kB），构建不再提示 >500kB；3D 实验页（three.js ~990kB）为独立懒加载 chunk，仅访问 `/lab/room3d` 时加载。

### 浏览器手动验收记录

已在应用内浏览器（Chromium）冒烟验证：

- 首次启动完成数据库初始化，控制台无错误（头像/封面等均为内联 SVG，无外部资源请求）。
- 创建任务 → 完成任务，任务列表与完成计数即时更新。
- 记录一条带标签「电影」的瞬间 → 触发解锁浮层「新收藏品已入库 · 电影票根」→ 摆进房间墙面挂位 → 首页房间与收藏详情显示摆放位置与来源。
- 好友小满房间只读参观 → 收下友谊信封进入图鉴，再次收下不再重复入库。
- 项目地图加载示例项目 → 依次标记 3 个节点为已探索，视图缩放/平移正常。
- 设置页点击「导出 ZIP 备份」成功生成并下载 `life-sim-backup-*.zip`。
- 收藏、档案、设置页访问无控制台错误。

---

## 9. 构建与部署

```bash
npm run build
# 将 dist/ 目录部署到任意静态托管（Nginx、Netlify、Vercel、Cloudflare Pages、GitHub Pages 等）
```

应用使用 `BrowserRouter`，生产环境必须把未知路径回退到 `index.html`：

- **Netlify / Cloudflare Pages**：已提供 `public/_redirects`（构建后位于 `dist/_redirects`）：`/* /index.html 200`。
- **Vercel**：已提供 `vercel.json`，将所有路径 rewrite 到 `/index.html`。
- **Nginx** 示例：

```nginx
location / {
  try_files $uri $uri/ /index.html;
}
```

- **子路径部署**（如 GitHub Pages 的 `/repo/`）：需在 `vite.config.ts` 设置 `base`，并把 `BrowserRouter` 换成 `HashRouter` 或配置对应的 basename 与回退规则；默认按根路径部署。
- **HTTPS 建议**：现代浏览器对裸 IP 或域名会自动尝试 HTTPS（HTTPS-First / HTTPS-Upgrade）。如果服务器只在 80 端口提供 HTTP，用户在地址栏直接输入地址可能被升级到 443 后超时。生产环境请为访问地址配置证书并监听 443，保留 80 端口做 301/307 跳转到 HTTPS；仅临时体验时请在地址中显式写出 `http://`。

**数据与部署的关系**：构建产物不包含任何用户数据；用户数据保存在各自浏览器的 IndexedDB（按站点源隔离）。更换域名、端口或清除站点数据都会导致看不到旧存档，请在更换设备/域名前先导出 ZIP 备份。

**升级注意**：当前数据库版本为 `v3`。未来若修改表结构，只追加 Dexie `version(n+1)` 并编写 `upgrade`，不要删除或重建已有数据库；更高的 `dbVersion` 备份会被旧版应用以 `BACKUP_VERSION_UNSUPPORTED` 拒绝，避免旧代码破坏新数据。

---

## 10. 默认内容、适配说明与后续可替换点

由于需求未提供原型稿或美术资源，应用采用了一套完整可运行的默认内容，均可按需替换：

- **美术资源**：`src/assets/artwork.ts` 中所有房间背景、家具、收藏品与项目封面均为代码自绘的内联 SVG data URL。替换真实设计稿时，只需保持 `ROOM_SCENE` 的逻辑坐标系（1920×1080）与 `slots` 坐标一致，或修改 `ROOM_SCENE` 坐标；收藏品模板的 `imageUrl` / `silhouetteUrl` 可直接换成新的资源路径。目前剪影与已获得插画使用同一份 SVG（通过界面去色/剪影容器呈现未获得状态），也可为 `silhouetteUrl` 单独提供剪影图。
- **内置模板与规则**：`src/infra/seedData.ts` 中 38 个收藏品（含 4 个奖励套装的 16 件收藏品与 6 件专注掉落家具）、13 条规则、3 位模拟好友及种子留言、示例项目均为示例内容；可按同样结构增删（初始化只补齐不存在的模板/规则，不会覆盖用户已修改的数据）。
- **首页与主题美术**：`public/ui/`（含 `home/` 手绘图标与客厅/房间背景）、`public/ui/onboarding/` 等为首页场景、按钮与引导素材；`src/styles/` 下 `home-hud.css` / `cozy-buttons.css` / `cozy-theme.css` 等负责首页 HUD 与手绘纸质主题按钮，样式变量集中在 `src/index.css`。
- **示例项目**：首次初始化会写入「我的第一个长期项目」（含 3 个节点与连线），便于直接体验地图；可编辑、归档或删除。好友功能为纯本地模拟（无真实账号、网络请求、消息推送或多人同步）。
- **存储限制**：IndexedDB 容量取决于浏览器与设备（常见为数百 MB 至数 GB 量级）；大量高清图片可能触发配额限制，应用会在写入失败时提示 `STORAGE_ERROR`。建议定期导出备份并清理不再需要的瞬间图片。
- **时区与日期**：任务「今天」、瞬间时间轴与年度回顾依据设备本地时间；备份 `exportedAt` 为 UTC ISO 字符串。
- **兼容性**：面向支持 IndexedDB、`100dvh`、`env(safe-area-inset-*)` 与现代 ES2022 的浏览器（Chrome / Edge / Safari / Firefox 近两年版本）；未针对旧版 IE 或旧 Android WebView 做兼容。
- **未包含**：真实后端/云同步、多用户/真实好友、推送通知、PWA 离线缓存（Service Worker）、导出为图片分享等，均不在本次需求范围内。

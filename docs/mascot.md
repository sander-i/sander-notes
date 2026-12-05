# 桌宠移植说明

本站左下角的 Gemini 猫娘移植自 [lokicorvus/crosspet](https://github.com/lokicorvus/crosspet)，**对齐版本 1.4.1（2026-11-24）**。CrossPet 是 macOS / Windows 桌面应用，本站只移植「网页里能独立运行的那部分宠物行为」，不包含桌面壳、AI 状态接入和站外功能。

本文记录哪些行为是从上游逐项对齐的、哪些是**有意裁剪**，以及同步上游时该看哪些文件。下次检查差异时先读本文，避免把裁剪项误判成漏移植。

## 许可

- 立绘与台词：CrossPet `characters/gemini/`，CC BY-NC-SA 4.0，仅用于本站非商业装饰。
- 行为代码：CrossPet `app/web/index.html` 等，MIT。
- 页面内的署名与许可链接见 `src/components/Mascot.astro` 顶部 `pet-credit`。

## 文件

| 路径 | 职责 |
|---|---|
| `src/components/Mascot.astro` | DOM、菜单、样式、CSS 身体动作 |
| `src/lib/mascot-pet.ts` | 状态机、交互、拖动/甩动、贴边、问候、闲置 |
| `src/data/gemini-poses.ts` | 可切换姿态清单；`geminiIdleFrames` 是 idle 随机帧 |
| `src/data/gemini-lines.ts` | 台词表（来自上游 `character.json` 的 `lines`） |
| `static/gemini/` | 立绘（220px 宽）与 `thumbs/` 缩略图（64px） |

## 已对齐的上游行为

- 姿态清单与立绘：上游 `characters/gemini` 去掉 3 张卡片图（`avatar`、`portrait`、`portrait-card`）和 3 个桌面场景姿态（`mini`、`roll_call`、`drink`）后，本站全部收录。
- `idle-2`、`idle-3` 按上游 `App+Characters.swift` 的规则视为 `idle` 的随机帧，不是独立姿态；每次回到待机随机挑一张。
- 台词逐字一致；招呼语一致。
- `MOTION` / `TRANSIENT` 与上游重叠项一致，包括 `compact → pet-m-squish`、`float → pet-m-float`。
- `DWELL 2500`、`SLEEP_AFTER 10min`、`ANGER_DECAY 2`、怒气阈值 `20/45/75`、红温 3.5 秒后进入赌气、赌气 45 秒自行消气。
- 闲置动作池：`idleActions`（float）双份 + `hum` / `stretch` / `yawn`；触发概率 0.42。
- 时段与节日问候：时段划分、农历表 2026–2036、单日节日优先、凌晨 5 点前算前一天、每个时段/节日只问候一次。
- 摸头 / 戳 / 睡觉叫醒 / 生气时摸头哄人 / 甩动生气。
- 贴边判定按上游 `App+Dock.swift`：身体中线离视口边小于身宽 30% 才吸边；甩过之后松手不吸边。
- 甩动判定按上游 `DragView.swift`：18px 反向位移、0.9 秒内两次反转、0.3 秒最多触发一次。

## 有意裁剪（不要当作漏移植）

以下能力依赖桌面外壳、AI 事件或站外服务，静态博客没有对应数据源，故未移植：

| 上游能力 | 未移植原因 |
|---|---|
| AI 工作状态（`applyCharState`、`charState`、`aiActivity`） | 需要 Claude Code / Codex / OpenCode 等钩子事件；本站无事件源。`listening`、`thinking`、`reading`、`writing`、`running`、`searching`、`delegating`、`drawing`、`asking`、`update`、`oops`、`compact`、`tired` 等仍保留为可手动切换的姿态。 |
| 额度 / 余额（`setQuota`、`quota-bars.js`、峰谷时段） | 依赖桌面端读取各家 AI 的额度文件或接口。额度低自动变 `tired` 的逻辑也未移植。 |
| 多桌宠（`setRole`、`setMultiPets`、`gather`、`companion`） | 单页面单只宠物；`busy_left`、`busy_right`、`swamped_left`、`swamped_right` 立绘保留但没有触发入口。 |
| 迷你小帮手（`mini-helper.js`、`mini.webp`） | 依赖好友关系与多角色清单。 |
| 彩蛋（`playEgg`、`pop` / `pretend` / `caught`、egg 角色） | 依赖多角色与随机访客流程，属于桌面端玩法。 |
| `roll_call`（集合点名）、`friend_up`（关系升级） | 依赖多桌宠集合与好友系统。 |
| `drink`（喝水提醒）、久坐提醒 | 依赖桌面设置与提醒计时。 |
| `longThink`（深度思考） | Gemini 的 `character.json` 未配置；桌面端由 AI 状态驱动。 |
| 小本子、好友关系、`pair-chat`、群聊、反馈、设置页 | 桌面应用功能，与博客无关。 |
| 更新提示 / 道别退出 / 托盘 / 快捷键 / 开机启动 / 点击穿透 | 由 macOS / Windows 外壳负责。 |
| `effects.js` 的 SVG 特效层（皇冠、星光、粒子、终端窗等） | 本站只用 CSS 做身体动作；没有独立的特效画布。 |
| 眨眼帧 `idle-blink` | Gemini 角色没有这张图。 |
| 工作状态台词 `busy`、`swamped`、`shakeWork`、`shakeAsk`、`shakeMulti`、`workAnnoyed`、`workPuffed`、`workRedhot` | 没有 AI 工作状态入口，保留无意义。 |
| `avatar`、`portrait`、`portrait-card`、`mini`、`roll_call`、`drink` 素材 | 分别属于设置页卡片、迷你小帮手、集合点名、喝水提醒，本站不使用。 |

## 本站新增（上游没有）

- 形象模式：
  - **随机形象**：从菜单全部姿态里随机挑一张作为待机立绘，尽量不连续重复。首次访问的默认模式由 `src/lib/mascot-pet.ts` 的 `DEFAULT_POSE_MODE` 决定，当前为 `random`。
  - **常驻形象**：节假日显示对应 `fest_*` 立绘；非节假日按当前时段显示 `greet_dawn` / `greet_morning` / `greet_noon` / `greet_afternoon` / `greet_evening` / `greet_night`。跨时段或进入节日时，待机状态下每分钟自动刷新。
  - **指定形象**：点菜单里的具体姿态，设为待机立绘，并切到手动模式。
  - 模式存在 `localStorage` 的 `mascot-mode`；旧版本只存过 `mascot-pose` 的访问者按手动模式迁移。
- 顶栏搜索联动：顶栏搜索框展开（点击 / 聚焦）时临时演 `searching`，收起后回到当前形象模式。搜索展开期间不触发闲置动作和时段问候。
- 「去休息」隐藏与「叫回桌宠」按钮。
- 页面内 pointer 拖动；位置、贴边方向、隐藏状态持久化。
- 贴边时鼠标移上去换 `edge_*_peek` 探头图。
- 右键 / 长按打开菜单；`Esc`、滚动、点外部关闭。
- 气泡按姿态自动收起（桌面版通常保留到下一句）。
- 摸头 / 戳 / 回角落 / 休息四个菜单动作。

## 同步上游时看哪里

1. 台词：`characters/gemini/character.json` 的 `lines` → `src/data/gemini-lines.ts`。只复制非工作状态键。
2. 姿态：`characters/gemini/*.webp`。排除卡片图与桌面场景姿态；`foo-2.webp`、`foo-3.webp` 是 `foo` 的帧，不是新姿态。
3. 动作与节奏：`app/web/index.html` 的 `MOTION`、`TRANSIENT`、闲置 `setInterval`、`react`、`shaken`、`coaxHer`、`forgive`、`timeGreet`、`festivalOf`。
4. 外壳常量：`app/mac/DragView.swift`（甩动）、`app/mac/App+Dock.swift`（贴边）、`app/mac/App+Characters.swift`（文件到姿态的归组规则）。
5. 对齐后更新本文顶部的版本号与日期。

## 变更记录

- 2026-12-05：新增形象模式。默认随机形象；常驻形象按节假日 / 六个时段显示 `fest_*` 或 `greet_*`；菜单可切随机 / 常驻，点具体姿态进入手动模式。顶栏搜索展开时临时显示 `searching`，收起后恢复当前模式。
- 2026-12-05：对齐 1.4.1。修正 `idle-2` / `idle-3` 为待机随机帧；补 `compact` 的 `pet-m-squish`；`float` 回退改 4000ms；甩动改为 18px / 0.9 秒两次反转 / 0.3 秒节流；甩后不吸边；贴边改为中线 30% 身宽；时段问候不再被登场招呼冷却挡住；无台词姿态清空气泡。

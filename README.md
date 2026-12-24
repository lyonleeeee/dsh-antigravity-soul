# Antigravity Soul 主题（dsh-antigravity-soul）

为 [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness) 打造的 Google Antigravity 风格主题：**品牌保持 DeepSeek 原样，界面往 Antigravity 原版靠**。

| 浅色 · 首页 | 深色 · 首页 |
| --- | --- |
| ![light home](assets/screenshot-1-light-home.png) | ![dark home](assets/screenshot-2-dark-home.png) |

| 浅色 · 无侧栏 | 深色 · 无侧栏 |
| --- | --- |
| ![light no sidebar](assets/screenshot-3-light-no-sidebar.png) | ![dark no sidebar](assets/screenshot-4-dark-no-sidebar.png) |

## 特性

1. **品牌不动**：不覆盖 `sidebar.brand.mark` / `sidebar.brand.name` 槽位 —— 左上角保持 deepseek 鲸鱼 + HARNESS 字标。
2. **运行态鲸鱼保留**：不把「深度求索中」的鲸鱼图标换成拱形 A —— 运行时还是 DeepSeek 自己的鲸鱼。
3. **Antigravity 首页**（`soulHome` 开关，默认开）：新会话页用 Antigravity 应用的首页版式 —— 112px 渐隐水印 + 三句轮换问候语（按页面语言取中/英，每日轮换）+ 顶部柔光。水印用的是 **DeepSeek 自己的鲸鱼标志**（`FishLogo` 原始路径，取自 `@deepseek-ai/dsh-client-ui-primitives`），不是 Antigravity 的拱形 A。
4. **节日雪点装饰**（`starfield` 开关，默认开）：还原 Antigravity 原版 —— 只在输入框上方画一小条动态雪点带（124px 高 canvas，上探 96px、左右各外扩 16px）：约 40 颗细小雪点飘落、摇摆，在输入框顶部积成薄雪脊；首页与会话窗口都在。窗口其余部分保持自己的背景色，不会被占满或挖空；深色白点、浅色蓝点，系统开启「减弱动态效果」时停在当前帧。
5. **四边铺满（对齐原版）**：工作区通铺到窗口四边 —— 取消内嵌圆角卡片与四周留白，整个窗口是一块连续表面；侧栏与右侧预览面板保留自己的填充。顶栏、正文、底栏同层。
6. **配色对齐原版**：背景浅 `#FFFFFF` / 深 `#070708`，强调色浅 `#2F75C3` / 深 `#2F71E3`；侧栏与主表面同色。

## 外观设置

在「插件 → Antigravity 主题」详情页，或「设置 → 通用 → Antigravity 主题外观」：

- **配色卡下拉菜单**：默认只显示当前色卡名与色条，不铺开；点「配色卡」触发按钮后弹出纵向下拉菜单（与 DSH 原生语言菜单同款），按 SeSoul 高级感 / 蓝灰三色 / Aura 双色 / 原版分组，选中项打勾，点选自动收起，点外部或 Esc 关闭。共 22 张 Lyon 原色卡 + 原版：SeSoul 8 组、蓝灰三色 9 种排序、Aura 双色 5 组（其中酸柠檬×爱琴海、稻香黄×烟雾蓝两组暖黄需点名才用，不主动混用），默认蓝灰 1。色卡按明度派生明暗两套 `--dsw-*` token，通过官方 `ctx.theme.overrideTokens()` 应用，明暗外观仍跟随系统/原生设置。
- **强调色下拉菜单**：钢蓝 / 深蓝 / 枫绿 / 森林绿 / 红棕 + 自定义取色器，叠加在色卡之上；不使用紫色、渐变、金色。
- **高级开关**（默认收起，点标题右侧「展开 / 收起」）：14 项外观 + 3 项动效开关，其中「节日雪点装饰」「Antigravity 首页：鲸鱼水印 + 问候语」默认开；「恢复默认」会一并重置预设与强调色。

**持久化**：DSH Desktop 每次启动换随机端口，浏览器 `localStorage` 按 origin 隔离，重启即丢。本插件的偏好由宿主半区原子写入 `~/.dsh/storages/dsh-antigravity-soul.json`（通过 `/dsh-antigravity-soul/prefs` 同源路由同步），`localStorage` 仅作首帧缓存；侧栏宽度与设置区展开状态同样跨重启保留。

## 测试

```sh
npm test
```

15 个零依赖用例，覆盖宿主持久化与同源围栏、预设/强调色 token 层、图标官方契约、设置 UI 结构与发布包瘦身。

## 安装

```sh
/Applications/DeepSeek\ Harness.app/Contents/Resources/runtime/cli/bin/dsh plugin --profile desktop add /path/to/dsh-antigravity-soul
```

或在 DSH「插件 → 添加插件」指向本目录。启用后刷新一次 Web UI；离线字体路由需重启宿主加载。

## 兼容性

- DSH `^0.3.0-rc.1`（实测 `0.3.0-rc.4` desktop / web）
- 雪点带为 canvas 2D，无 WebGL 要求

## 许可与致谢

MIT。鲸鱼标志路径取自 DSH 自带的 `@deepseek-ai/dsh-client-ui-primitives`（仅引用，未改动）；内置字体遵循 `fonts/OFL.txt`。

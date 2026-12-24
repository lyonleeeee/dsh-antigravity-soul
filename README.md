# Antigravity Soul 主题（dsh-antigravity-soul）

为 [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness) 打造的 Google Antigravity 风格主题：**品牌保持 DeepSeek 原样，界面往 Antigravity 原版靠**。

| 浅色 · 首页（冰蓝冷灰） | 深色 · 首页（暗紫柔咖） |
| --- | --- |
| ![light home](assets/screenshot-1-light-home.png) | ![dark home](assets/screenshot-2-dark-home.png) |

| 浅色 · 无侧栏 | 深色 · 无侧栏 |
| --- | --- |
| ![light no sidebar](assets/screenshot-3-light-no-sidebar.png) | ![dark no sidebar](assets/screenshot-4-dark-no-sidebar.png) |

## 特性

1. **品牌不动**：不覆盖 `sidebar.brand.mark` / `sidebar.brand.name` 槽位 —— 左上角保持 deepseek 鲸鱼 + HARNESS 字标。
2. **运行态鲸鱼保留**：不把「深度求索中」的鲸鱼图标换成拱形 A —— 运行时还是 DeepSeek 自己的鲸鱼。
3. **Antigravity 首页**（`soulHome` 开关，默认开）：新会话页用 Antigravity 应用的首页版式 —— 112px 渐隐水印 + 三句轮换问候语（按页面语言取中/英，每日轮换）+ 顶部柔光。水印用的是 **DeepSeek 自己的鲸鱼标志**（`FishLogo` 原始路径），不是 Antigravity 的拱形 A。
4. **节日雪点装饰**（`starfield` 开关，默认开）：只在输入框上方画一小条动态雪点带（124px 高 canvas，上探 96px、左右各外扩 16px），首页与会话窗口都在。
5. **四边通铺（默认开，对齐原版）**：工作区铺满窗口四边，无内嵌圆角卡片与四周留白；关闭「四边通铺工作区画布」开关可恢复圆角内嵌卡片画布。
6. **Lyon 的 17 张原色卡：按浅色 / 深色分类，原色直用，中英文双语命名**
   - 17 张原色卡原样录入（色值一字不改），明确分为**浅色色卡 11 张**（蓝灰三色 9 + SeSoul 浅色 2）与**深色色卡 6 张**（雅墨玄黑 / 暗紫柔咖 / 商务蓝棕 / 墨青浅金 / 复古红棕 / 夜空墨蓝），另保留 Antigravity 原版，共 18 套。
   - 每张卡有中文名与英文名，按当前界面语言自动切换显示（例如 冰蓝冷灰 `Glacier Grey`、暖白藏蓝 `Ivory Navy`、冷瓷钢蓝 `Porcelain Steel`、雅墨玄黑 `Ink Noir`、暗紫柔咖 `Plum Mocha`、夜空墨蓝 `Midnight Navy`、Antigravity 原版 `Antigravity Original`）。
   - **每张卡只属于一个明暗类别**，不把浅色卡反转生成深色、也不把深色卡反转生成浅色；点选色卡时同步把 DSH 外观切到对应模式。
   - **三色卡原色直摆三个位置**：底色原色直铺画布与侧栏、主色原色做品牌/按钮/链接强调、辅色原色做选中色块；不混白混黑、不生成新 hex。
   - **零混色红线**：所有界面颜色只用色卡原色 hex、纯白与中性黑/白、以及原色自身的 `rgba()` 透明度，绝不把两颗色混成新的 hex。

   蓝灰 9 张命名一览（底色气质 + 主色）：

   | ID | 中文名 | English | 原色（底色 / 主色 / 辅色） |
   | --- | --- | --- | --- |
   | `tri-1` | 冰蓝冷灰 | Glacier Grey | `#CDDADB` / `#3472A1` / `#A1A8AE` |
   | `tri-2` | 暖白藏蓝 | Ivory Navy | `#FAF8F0` / `#09568C` / `#9E9982` |
   | `tri-3` | 暖灰藏蓝 | Taupe Navy | `#C9C2BD` / `#09568C` / `#8D9CA0` |
   | `tri-4` | 冰蓝暖灰 | Glacier Taupe | `#CDDADB` / `#3472A1` / `#9E9982` |
   | `tri-5` | 冷瓷钢蓝 | Porcelain Steel | `#EAEBEF` / `#3472A1` / `#09568C` |
   | `tri-6` | 米白钢蓝 | Ivory Steel | `#FAF8F0` / `#3472A1` / `#CDDADB` |
   | `tri-7` | 暖灰钢蓝 | Taupe Steel | `#C9C2BD` / `#3472A1` / `#EAEBEF` |
   | `tri-8` | 冰蓝藏蓝 | Glacier Navy | `#CDDADB` / `#09568C` / `#3472A1` |
   | `tri-9` | 冷瓷藏蓝 | Porcelain Navy | `#EAEBEF` / `#09568C` / `#A1A8AE` |

7. **强调色**（14 色网格 + 自定义）：钢蓝 / 深蓝 / 爱琴海蓝 / 克莱因蓝 / 枫绿 / 森林绿 / 静谧青 / 红棕 / 豆沙裸 / 浅砂杏 / 高级深灰 / 夜空墨蓝 / 香槟银 / 雅墨黑 + 自定义取色器与 Hex 输入；默认「跟随色卡」，可随时单独切回，不重置其他设置；所选颜色深浅模式原样使用，不自动提亮或反转；按钮文字对比色自动取白/墨黑保证可读。不使用紫色、渐变、金色。

## 外观设置

在「插件 → Antigravity 主题」详情页，或「设置 → 通用 → Antigravity 主题外观」：

- **两行左标题右控件**：`配色预设`、`强调色`。控件与 DSH 原生语言选择器同款尺寸，使用官方 `@deepseek-ai/dsh-client-ui-primitives` 的 `<Menu portal align="end">`（CSS Anchor Positioning）：紧贴按钮下方/上方右对齐，**点空白处、Esc、点选后都会关闭**，支持方向键与搜索。
- **配色预设菜单**：按「浅色色卡」「深色色卡」两组展示（共 18 项，含搜索框，可按中英文名称或色值过滤），每行带三色色条，当前项打勾，菜单高度受限可滚动。
- **强调色菜单**：首行「跟随色卡」，下方 7×2 圆点网格（14 色）+ 底部固定自定义栏：取色器 + Hex 输入框（支持 `#RRGGBB` 或 6 位简写，回车/「应用」生效；输入期间不误关菜单、不写盘）。
- **高级开关**（默认收起，点标题右侧「展开 / 收起」）：14 项外观 + 3 项动效开关；「恢复默认」一次原子重置全部偏好（17 开关 + 配色卡 + 强调色）。

## 持久化与首帧

- **官方 `Config` + `configForms`**：宿主半区导出带 `.volatile()` 的 `Config` schema（17 个布尔 + `preset` + `accent`，共 19 项），调用 `settings.configure({ auto: false })`，客户端通过 `ctx.configForms.get('antigravity-soul')` 读写——与 `@deepseek-ai/dsh-client-ui-theme` 同一套机制。偏好落在 profile 的 `cordis.patch.yml`（`id: antigravity-soul` 的 `config` 覆盖层），支持实时热更新、schema 校验、revision 乐观锁、写入排队、失败回滚与跨窗口 `settings/document-updated` 同步；**不再自建 HTTP `/prefs` 路由，不再用 localStorage 存主题偏好**。
- **首帧零闪烁**：`webserver/index-inject` 注入三行——`style`（`data-ag-theme` 作用域下的色卡原色 CSS 变量与画布底色）、`global`（`__AG_SOUL_BOOT_PREFS__` 快照）、`body` 脚本（首帧前设好 `data-ag-*` 根属性）。Desktop `dsh-app://app` 与 Web `http://127.0.0.1:<port>` 均生效，卸载时 `clearRootAttributes()` 同步撤掉作用域规则。
- **旧数据一次性迁移**：若存在 v0.2 遗留的 `$DSH_HOME/storages/dsh-antigravity-soul.json`，宿主启动后一次性把其中有效的开关/预设/强调色补写进新配置（**不覆盖**你在新系统已设置过的字段，**不删除也不修改**原 JSON），成功后写 `dsh-antigravity-soul.json.migrated-v3` 标记，失败自动重试。旧版本里已下线的预设 id 会自动回落到默认「冰蓝冷灰」。
- 折叠状态与拖拽侧栏宽度仍保存在浏览器 localStorage（纯 UI 本地状态，避免拖拽窗口时频繁写配置）。

## 测试

```sh
npm test        # 先校验共享核心内联同步，再跑 16 个零依赖用例
npm run sync:core  # 修改 theme-core.cjs 后同步内联到 client.js
```

16 个用例覆盖：共享核心内联一致性、中英文案键一致、宿主 `Config` schema 默认值与旧预设归一、不注册 `/prefs` 路由、首帧 `index-inject` 三行输出、旧 JSON 迁移不删原文件、17 张原色卡 hex 原样保留与浅/深分类、蓝灰 9 新中英文名唯一性、三色卡原色直铺、**零混色红线（逐 token 断言无新 hex）**、`ConfigForm` 控制器乐观更新/旧回声抑制/失败回滚/原子 reset/dispose、官方 `<Menu>` 交互（分组、外点 `onClose`、点选即关并同步模式）、英文界面卡名渲染、强调色「跟随色卡」与 Hex 输入校验、四边通铺无 CSS 圆角冲突、发布包契约。

## 安装

```sh
/Applications/DeepSeek\ Harness.app/Contents/Resources/runtime/cli/bin/dsh plugin --profile desktop add /path/to/dsh-antigravity-soul
```

或在 DSH「插件 → 添加插件」指向本目录。启用后刷新一次 Web UI；离线字体路由需重启宿主加载。

## 兼容性

- DSH `^0.3.0-rc.1`（实测 `0.3.0-rc.5` Web）
- 运行时依赖 `@deepseek-ai/schemastery`（与宿主同版本 `3.20.1`，随 npm 依赖安装）
- 雪点带为 canvas 2D，无 WebGL 要求

## 许可与致谢

MIT。鲸鱼标志路径取自 DSH 自带的 `@deepseek-ai/dsh-client-ui-primitives`（仅引用，未改动）；内置字体遵循 `fonts/OFL.txt`。

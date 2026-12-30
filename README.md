# Antigravity Soul 主题（dsh-antigravity-soul）

为 [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness) 打造的 Google Antigravity 风格主题：**品牌保持 DeepSeek 原样，界面往 Antigravity 原版靠**。

| 浅色 · 首页（原版） | 深色 · 首页（原版） |
| --- | --- |
| ![浅色首页](assets/antigravity-original-light-home.png) | ![深色首页](assets/antigravity-original-dark-home.png) |

| 浅色 · 无侧栏 | 深色 · 无侧栏 |
| --- | --- |
| ![浅色无侧栏](assets/antigravity-original-light-collapsed.png) | ![深色无侧栏](assets/antigravity-original-dark-collapsed.png) |

## 特性

- **品牌不动**：保留 deepseek 鲸鱼 + HARNESS 字标，运行态鲸鱼图标保持原样。
- **Antigravity 首页**：112px 渐隐鲸鱼水印 + 中/英轮换问候语 + 顶部柔光。
- **节日雪点**：输入框上方一小条飘落雪点，在框顶积成薄雪脊。
- **四边通铺**：工作区铺满窗口四边，默认开启；可关闭恢复圆角内嵌画布。
- **Antigravity 原版（日夜双模）+ 17 张原色配色卡**：原版自带完整的日/夜两套 token，单列一组、选中不改你当前的外观；17 张卡按浅色 / 深色分类，原色直用不混色，中英文双语命名；另含 14 种强调色与自定义 Hex。
- **细节打磨**：250px 侧栏下限与折叠宽度记忆、34 组模型厂商图标、离线 Inter / JetBrains Mono 字体、Antigravity Markdown 排版、平滑光标与消息轻盈入场。
- **深浅配对**：可选「随外观自动切换」，浅色用 A 卡、深色用 B 卡（默认 冰蓝冷灰 / 雅墨玄黑），可分别选择。
- **雪点强度**：少 / 标准 / 多三档；页签隐藏时雪点动画完全停帧，不再空转。
- **主题包导出 / 导入**：把整套偏好导出为 `antigravity-soul-theme.json`，换机或分享时导入即可。
- **主题自检**：设置区展开后可看插件版本、DSH 版本与声明范围是否匹配、当前生效 token 数、configForms 连接状态。

## 配色卡

浅色色卡 11 张 + 深色色卡 6 张，全部 17 张总览：

![配色卡总览](assets/palette-cards-overview.png)

| 浅色示例 · 冰蓝冷灰 | 深色示例 · 暗紫柔咖 |
| --- | --- |
| ![冰蓝冷灰](assets/screenshot-palette-light.png) | ![暗紫柔咖](assets/screenshot-palette-dark.png) |

蓝灰三色 9 张：

| 中文名 | English | 底色 / 主色 / 辅色 |
| --- | --- | --- |
| 冰蓝冷灰 | Glacier Grey | `#CDDADB` / `#3472A1` / `#A1A8AE` |
| 暖白藏蓝 | Ivory Navy | `#FAF8F0` / `#09568C` / `#9E9982` |
| 暖灰藏蓝 | Taupe Navy | `#C9C2BD` / `#09568C` / `#8D9CA0` |
| 冰蓝暖灰 | Glacier Taupe | `#CDDADB` / `#3472A1` / `#9E9982` |
| 冷瓷钢蓝 | Porcelain Steel | `#EAEBEF` / `#3472A1` / `#09568C` |
| 米白钢蓝 | Ivory Steel | `#FAF8F0` / `#3472A1` / `#CDDADB` |
| 暖灰钢蓝 | Taupe Steel | `#C9C2BD` / `#3472A1` / `#EAEBEF` |
| 冰蓝藏蓝 | Glacier Navy | `#CDDADB` / `#09568C` / `#3472A1` |
| 冷瓷藏蓝 | Porcelain Navy | `#EAEBEF` / `#09568C` / `#A1A8AE` |

SeSoul 8 张：雅墨玄黑 `Ink Noir`、暗紫柔咖 `Plum Mocha`、静谧青灰 `Serene Teal`、商务蓝棕 `Navy Tan`、墨青浅金 `Teal Gold`、复古红棕 `Retro Redwood`、极简双灰 `Minimal Grey`、夜空墨蓝 `Midnight Navy`（其中深色 6 张：雅墨玄黑 / 暗紫柔咖 / 商务蓝棕 / 墨青浅金 / 复古红棕 / 夜空墨蓝；浅色 2 张：静谧青灰 / 极简双灰）。

## 外观设置

在「插件 → Antigravity 主题」或「设置 → 通用 → Antigravity 主题外观」中调整：

- **配色预设**：`原版 · 日夜双模` 单列一组（选它不强制改外观）；其余按「浅色色卡 / 深色色卡」分组，支持搜索中英文名或色值；点选单边卡才随之切换到对应外观。
- **强调色**：默认跟随色卡，可另选 14 色或输入自定义 Hex。
- **高级开关**（默认收起）：14 项外观 + 3 项动效开关；「恢复默认」一键还原。
- **雪点强度**：少 / 标准 / 多。
- **深浅配对**：开关「随外观自动切换」，开启后分别选浅色卡与深色卡；手动选卡时也同步记住该外观的伙伴卡。
- **主题包**：导出 / 导入（JSON，字段白名单校验，未知字段忽略、非法值归一）。
- **自检**：展开高级区底部显示版本 / 兼容范围 / 主题生效 / token 数 / 偏好存储 / 当前外观。
- 选中自定义 Hex 强调色时，会实时提示它与当前背景的 WCAG 对比度（低于 4.5:1 标黄提醒）。
- 所有设置自动保存，重启后保持。

## 安装

```sh
/Applications/DeepSeek\ Harness.app/Contents/Resources/runtime/cli/bin/dsh plugin --profile desktop add dsh-antigravity-soul@0.2.2
```

或在 DSH「插件 → 添加插件」中搜索 `dsh-antigravity-soul` / 指向本目录安装。启用后刷新一次界面。

## 兼容性

- DSH `^0.4.0-rc.2`（实测 `0.4.0-rc.2`）
- 雪点带使用 canvas 2D，无 WebGL 要求
- 0.4 适配审计：78 个 `[class*='…']` 钩子全部在 0.4 的 DSH 客户端 bundle 中存在；`data-windows-menu` 已不在 0.4 客户端，Windows 菜单隐藏规则在该版本为无害空转
- `npm run audit:dsh` 可重跑上述兼容性审计（读本机 DSH 的 app.asar）

## 开发与验证

```sh
npm test          # 21 个零依赖回归测试
npm run audit:dsh # DSH 客户端 DOM 钩子审计
```

GitHub Actions（`.github/workflows/test.yml`）在 push / PR 时运行 `npm test` 与 `npm pack --dry-run`。
`@deepseek-ai/schemastery` 钉死 `3.20.1`：宿主 `Config` schema 的 volatile 能力来自该版本的公开 API，升级需同步验证。

## 许可

MIT。鲸鱼标志引用自 DSH 自带的 `@deepseek-ai/dsh-client-ui-primitives`（未改动）；内置字体遵循 `fonts/OFL.txt`。

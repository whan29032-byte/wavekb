# WaveKB Token 体系

代码位置：`apps/web/src/app/globals.css`。颜色通过 Tailwind v4 `@theme inline` 暴露为 `bg-*`、`text-*`、`border-*`、`ring-*`。

## 新版首页主视觉

首页、书架、图书详情和宽屏账户入口使用学园都市夜景。普通内页默认采用「深海波纹」的明暗纸面。已选择「云景紫」的用户保留原有配色。页级标题使用同一套衬线字型，主要按钮使用胶囊形状。

| Token | 值 | 用途 |
| --- | --- | --- |
| `--academy-night`、`--academy-ice` | `#031930`、`#8be5ff` | 首页夜空背景及冰蓝强调色。 |
| `--landing-bar-height`、`--landing-edge` | 64–72px、5vw 与最大版芯 74rem | 首页导航高度、锚点和主内容边距。 |
| `--landing-accent`、`--landing-rule`、`--landing-threshold` | 冰蓝与白色混合、17% 白、`#ffdc89` | 主按钮、图表分隔线和验证虚线。 |
| `--academy-landscape`、`--showcase-surface`、`--showcase-ink` | 山湖夜景、`#123d60`、`#ffffff` | 图书馆、翻页和重点展示。 |
| `--book-soft-break` | `none` 或 `inline` | 原书正文局部样式。重排时隐藏中文行内断行，选择原换行时显示，保留原始字符。 |
| `--showcase-action`、`--showcase-on-action` | `#103551`、`#ffffff` | 封面区的实心按钮。 |
| `--site-header-height`、`--site-gutter` | 64px／72px（标准字号）；`clamp(1rem, 4vw, 3rem)` | 共享站点页头和主要内容边距。 |
| `--font-display` | 本地 Fraunces Soft 600、Georgia | 拉丁字母展示字体。 |
| `--font-ui`、`--font-heading` | 系统无衬线、苹方、微软雅黑、思源黑体 | 正文、控件和次级标题。 |
| `--font-editorial` | 宋体、思源宋体、Georgia | 中文页级与长文标题，通过 `type-editorial` 应用 500 字重及 1.2 行高。 |
| `--leading-prose` | 1.85 | 长文段落的默认行高。 |

在明暗模式和不同屏幕宽度下检查首页标题、图解、说明和操作的实际对比度。离线回退也使用深蓝纸面、衬线标题与胶囊按钮。

展示字体来源为 Google Fonts 固定版本 `ac502d8eff76ef4d9477cdcc8ef7d0c84fde5372` 的 Fraunces 可变字体。使用 FontTools 固定 `opsz=90, wght=600, SOFT=60, WONK=0`，保留 `U+0020-007E` 后生成本地 WOFF2。项目随字体分发 SIL OFL 1.1。 [固定来源](https://github.com/google/fonts/tree/ac502d8eff76ef4d9477cdcc8ef7d0c84fde5372/ofl/fraunces)

## 内页宽度与留白

| 变量 | 值 | 使用方式 |
| --- | --- | --- |
| `--site-content` | `74rem` | 社区板块、知识库、订阅与个人主页的内容宽度上限。阅读正文可另设较窄的行宽。 |
| `--site-edge` | `max(var(--site-gutter), (100% - var(--site-content)) / 2)` | 宽屏顶栏与内容左、右边缘对齐。 |
| `--page-top` | `clamp(1.25rem, 2.5vw, 2.5rem)` | 顶栏与内页首块内容的距离。 |

## 1. Primitive → Semantic → Component

```text
Primitive        #185580, #10263b, #506477, 8px, 12px, 120ms ...
      │
      ▼
Semantic         --primary, --foreground, --muted-foreground, --border,
                 --success, --warning, --info, --radius-control, --motion-fast
      │
      ▼
Component        Button = primary + radius-pill + motion-fast
                 Card = surface + border + radius-card + shadow-card
                 Input = surface + border-strong + radius-control + ring
```

组件优先使用 Semantic Token；只有品牌铭牌、图标和 OG 图等例外使用固定值。

## 2. 语义颜色

| Token | Light | Dark | 用途 |
|---|---|---|---|
| `--background` | `#f6f9fc` | `#071827` | 页面底色 |
| `--surface` | `#ffffff` | `#0e2336` | 卡片、面板 |
| `--surface-subtle` | `#edf3f8` | `#0b1f31` | 次级面板、悬停底 |
| `--surface-sunken` | `#e4edf5` | `#051323` | 输入/代码/凹陷区域 |
| `--surface-inverse` | `#10283d` | `#edf6ff` | 反色面板 |
| `--foreground` | `#10263b` | `#edf6ff` | 主文本 |
| `--foreground-secondary` | `#30495e` | `#d2e3ef` | 强次文本 |
| `--muted-foreground` | `#506477` | `#aec5d8` | 辅助文本 |
| `--border` | `#d3e0eb` | `#294359` | 默认边框 |
| `--border-subtle` | `#e0e9f1` | `#223a4e` | 分割线 |
| `--border-strong` | `#71869a` | `#7794ae` | 控件边框 |
| `--primary` | `#185580` | `#8be5ff` | 主操作 |
| `--primary-selected` | 主题色 14% + 白 | 主题色 22% + 深色面板 | 选中/激活底 |
| `--success` | `#1d6e4e` | `#6dd3a8` | 成功、确认、目标命中 |
| `--warning` | `#7f5610` | `#f0c36a` | 警告、额度、待处理 |
| `--info` | `#2563a8` | `#8bbcf5` | 信息提示 |
| `--destructive` | `#b4232e` | `#ff7b85` | 危险、失败、撤销 |
| `--accent-gold-*` | 固定金棕 | 深色金棕 | 身份称号 |

文本与背景的实际配对应在实现页面上用 WCAG 2.2 AA 校验，不能只从 Token 名称推断。

## 3. 形状、深度、动效

| Token | 值 | 用途 |
|---|---|---|
| `--radius-control` | 8px | 输入、导航项 |
| `--radius-card` | 12px | 卡片、列表容器 |
| `--radius-panel` | 16px | 大面板、空态、浮层 |
| `--radius-pill` | 999px | 按钮、徽章 |
| `--control-height` | 44px | 控件最小高度 |
| `--shadow-xs` | 0 1px 2px | 静态卡片 |
| `--shadow-card` | 0 8px 24px | 面板 |
| `--shadow-card-hover` | 0 14px 34px | 可交互卡片悬停 |
| `--shadow-floating` | 0 18px 50px | 弹层、浮窗 |
| `--motion-fast` | 120ms | 颜色、边框、阴影 |
| `--motion-normal` | 200ms | 一般状态变化 |
| `--motion-slow` | 280ms | 面板进入/退出 |
| `--ease-standard` | cubic-bezier(.2,.7,.2,1) | 统一缓动 |

## 4. Tailwind 映射

新增的常用类：

```text
bg-surface-subtle  bg-surface-sunken  bg-surface-inverse  bg-primary-selected
text-foreground-secondary  text-inverse-foreground
border-border-subtle  border-border-strong
bg-success  text-success  bg-success-surface
bg-warning  text-warning  bg-warning-surface
bg-info  text-info  bg-info-surface
bg-destructive-surface
rounded-control  rounded-card  rounded-panel  rounded-pill
shadow-card  shadow-card-hover
text-display  text-title  text-heading  text-caption
```

## 5. 组件 Token 映射

| 组件 | 关键 Token |
|---|---|
| Button primary | `--primary-button` 或 `--primary`, `text-primary-foreground`, `radius-pill`, `motion-fast` |
| Button secondary | `bg-surface`, `border-strong`, hover `surface-subtle` |
| Button soft | `bg-primary-selected`, `text-primary`, border primary/15 |
| Input | `bg-surface`, `border-strong`, focus `ring`, invalid `destructive` |
| Card | `bg-surface`, `border`, `radius-card`, `shadow-card` |
| Interactive card | hover `border-primary/40`, `shadow-card-hover` |
| Badge | `rounded-pill`, 语义色 surface / border / text |
| PageHeader | `text-title`, `border-b`, `muted-foreground` |

## 6. 维护规则

- 新增颜色、阴影、半径、字号前，先检查是否已有语义 Token 可复用。
- 临时 HEX 必须写明用途和生命周期；第三方 Logo、OG 图、身份铭牌例外。
- 修改主题强调色时，必须同时验证 light/dark 按钮前景、焦点环和选中底色。
- 不覆盖 Tailwind 默认的 `rounded-lg`、`shadow-sm` 等尺度；使用项目命名，避免全站意外漂移。

## 7. 商业页面的兼容映射

| 角色 | Token | 用途 |
| --- | --- | --- |
| 页面底色 | `--academy-canvas` 映射 `--background` | 页面外壳 |
| 面板 | `--academy-surface` 映射 `--surface` | 导师、课程、订阅卡片 |
| 主文与次文 | `--academy-text`、`--academy-muted` 映射通用文字角色 | 页面正文、权益与辅助信息 |
| 边框与强调 | `--academy-border`、`--academy-accent` 映射通用边框和主操作 | 卡片、导航、焦点、SVIP 推荐 |

课程侧栏、导师和订阅页随全站外观切换。会员等级插画保留各自的资产，权益文字以渲染像素验收。

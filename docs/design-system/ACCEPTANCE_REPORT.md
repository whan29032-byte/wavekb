# WaveKB 设计系统验收报告

- 日期：2026-10-20
- 范围：全站语义 Token、共享组件、头部/移动导航/页脚、首页、知识库、社区板块、帖子详情、积分商城、后台导航与关键后台页面
- 环境：Windows 11、Node 24.15.0、pnpm 11.19.0、Next 16.3.8
- 证据目录：`apps/web/test-results/design-audit/`（本地生成，已被 Git 忽略）

> 本次是设计系统与视觉层改动，没有修改认证、支付、会员、导师订单、RLS/RPC、数据库迁移或知识正文。帖子互动功能所需的 `202610190001_community_engagement.sql` 是独立的后端迁移；生产环境仍需 Backend-first 发布。

## 自动化检查

| 检查 | 结果 | 命令/证据 |
|---|---|---|
| 全工作区类型检查 | PASS | `pnpm typecheck` |
| 前端 lint | PASS | `pnpm lint` |
| 生产构建（无公开配置） | PASS | `pnpm build` |
| 生产构建（公开 Supabase 配置） | PASS | `NEXT_PUBLIC_SUPABASE_URL=… NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=… pnpm build` |
| Storybook 构建 | PASS | `pnpm storybook:build` |
| 前端单元测试 | 1590 PASS / 1 FAIL | `pnpm test:web`；1 个失败为 Windows CRLF 下 service-worker offline shell 字节比较，属既有环境问题，CI Ubuntu 不受影响 |
| 互动/发布契约测试 | 14 PASS | 新增 `tests/community-engagement-postgres.test.mjs` + reward/deploy preflight |
| 根部署测试 | 一项既有 Windows 临时路径失败 | `tests/deploy-workflow.test.mjs`；marker/迁移选择断言通过 |

## 真实构建浏览器验收

使用生产构建 + 公开 Supabase publishable key，只读访问；Playwright Chromium。

| 页面 | 状态 | Hydration | 320/390/1280 横向溢出 | 结果 |
|---|---|---:|---:|---|
| `/` | 200 | 是 | 0 / 0 / 0 | PASS |
| `/knowledge` | 200 | 是 | 0 | PASS；当前导航“知识库”高亮 |
| `/community/idea_sharing` | 200 | 是 | 0 | PASS；当前导航“社区”高亮 |
| 社区首篇帖子详情 | 200 | 是 | 0 | PASS；点赞按钮 1 个；旧 schema 下计数为 0 |
| `/login` | 200 | 是 | 0 | PASS；输入框边框实际为 `rgb(132,145,161)` |
| 移动菜单打开 | 200 | 是 | 0 | PASS；`aria-expanded=true`，`nav` 可见 |
| 外观面板打开 | 200 | 是 | 0 | PASS；面板可见 |
| 暗色模式 `/` | 200 | 是 | 0 | PASS；`color-scheme: dark`，正文 `rgb(240,244,248)` |

交互回归：

- 移动菜单与外观面板点击可打开。
- Escape 关闭外观面板后焦点返回“网站外观”按钮；关闭移动菜单后焦点返回“展开主导航”按钮。
- 320px 首页无横向滚动，头部账号加载态已收敛为图标，不再撑破布局。

## 对比度实测

| 配对 | 比率 | 结论 |
|---|---:|---|
| Light 主文本 / 页面 | 15.29:1 | PASS |
| Light 次文本 / 页面 | 5.59:1 | PASS |
| Light 次文本 / 面板 | 5.93:1 | PASS |
| Light 主操作文字 / 主操作底 | 5.27:1 | PASS |
| Light 成功文本 / 成功浅底 | 5.69:1 | PASS |
| Light 警告文本 / 警告浅底 | 5.92:1 | PASS |
| Light 信息文本 / 信息浅底 | 5.53:1 | PASS |
| Light 危险文本 / 危险浅底 | 5.87:1 | PASS |
| Light 输入框边框 / 白底 | 3.21:1 | PASS（非文字 3:1） |
| Light 输入框边框 / 页面底 | 3.02:1 | PASS（非文字 3:1） |
| Dark 主文本 / 页面 | 16.01:1 | PASS |
| Dark 次文本 / 面板 | 7.99:1 | PASS |
| Dark 主操作文字 / 主操作底 | 7.25:1 | PASS |
| Dark 成功 / 成功浅底 | 7.52:1 | PASS |
| Dark 警告 / 警告浅底 | 8.85:1 | PASS |
| Dark 信息 / 信息浅底 | 7.76:1 | PASS |
| Dark 危险 / 危险浅底 | 6.39:1 | PASS |
| Dark 输入框边框 / 面板 | 3.92:1 | PASS（非文字 3:1） |

## P0 阻断项

| ID | 状态 | 说明 |
|---|---|---|
| P0-01 业务流程 | PASS | 未改认证、支付、会员、导师、RLS/RPC、知识正文 |
| P0-02 键盘/焦点 | PASS | 全局 focus-visible 3px；移动菜单/外观面板 Escape 返回触发元素；完整 Tab 矩阵未逐页穷举 |
| P0-03 操作反馈 | PASS | 现有成功/失败/加载/空态保留；共享控件增加 invalid 状态 |
| P0-04 表单 Label/错误 | PASS | Field/Label/FieldMessage/FieldHelp 统一；错误不只靠颜色 |
| P0-05 对比度 | PASS | 见上表 |
| P0-06 320px 布局 | PASS | 首页、知识、社区、帖子、登录均无横向溢出 |
| P0-07 真实数据 | PASS | 首页 161 条知识、6 个板块、原书来源来自真实数据；未虚构数量 |

## P1 重要项

| ID | 状态 | 说明 |
|---|---|---|
| P1-01 色阶职责 | PASS | 使用自定义 slate 语义色板并按 Radix 1–12 角色分工记录；品牌铭牌为登记例外 |
| P1-02 语义 Token | PASS | `globals.css` 三级 Token；新增页面无随机 HEX |
| P1-03 排版/间距/半径 | PASS | 共享组件和本次页面统一；其他历史页面保留增量迁移 |
| P1-04 组件状态 | PASS | Button/Field/Card/Badge/Nav 覆盖 hover/focus/disabled/selected；Loading/Error 沿用现有业务状态 |
| P1-05 Light/Dark | PASS | Light/Dark 截图与计算色验证；未穷尽所有页面暗色状态 |
| P1-06 弹层焦点 | PASS | 外观面板与移动菜单 Escape/焦点返回通过 |
| P1-07 200% 文字缩放 | NOT TESTED | 需要浏览器缩放专项 |
| P1-08 触控目标 | PASS | 主要控件 44px，小按钮 36px |
| P1-09 减少动效 | PASS（代码） | 全局与组件 `prefers-reduced-motion`；未做逐组件视觉录像 |
| P1-10 回归 | PASS | 类型、lint、构建、Storybook、前端单测；1 个 CRLF 环境失败保留说明 |

## P2 品质项

| ID | 状态 | 说明 |
|---|---|---|
| P2-01 首屏焦点 | PASS | 首页主标题 + 两个主/次动作；板块卡片辅助 |
| P2-02 数值排版 | PASS | 统计、积分、浏览/点赞使用 tabular-nums |
| P2-03 空/错/加载 | PARTIAL | 社区空态、登录/表单错误已验证；帖子互动在旧 schema 下优雅降级 |
| P2-04 图表语义 | N/A | 本次未改图表 |
| P2-05 文案 | PASS | 未新增空泛营销文案 |
| P2-06 视觉基准 | PARTIAL | 已生成截图，但尚未建立经批准的像素基准 |
| P2-07 依赖/性能 | PASS | 未新增运行时依赖；仅增加 CSS Token 和共享组件 |
| P2-08 文档 | PASS | `docs/design-system/`、`project-profile.yaml`、`design-system-kit/` |

## 阻塞与剩余风险

1. **后端迁移未部署**：当前生产 schema 没有 `post_engagement`、`post_likes`、`post_view_events`、`post_comment_images`。帖子详情已做兼容降级（200 可读），但互动计数为 0，`record_post_view` 在浏览器中返回 404。部署 `202610190001_community_engagement.sql` 后恢复。
2. **需要真实登录态**：积分商城、后台页面和发帖/评论/点赞写入未做真实账号视觉验收。状态：BLOCKED。
3. **未测试**：200% 文字缩放、读屏/axe、Safari/Firefox、全部暗色页面状态。
4. **Windows 测试/开发环境**：1 个 service-worker offline shell CRLF 失败和 1 个部署测试临时路径失败为既有环境问题，不属于本次设计改动。该 Windows 环境的 `next dev` 还出现 HMR WebSocket 握手失败、客户端未 hydrate；因此交互验收使用生产构建完成，生产/CI 不受影响。

## 回滚

本次设计改动不涉及数据库和业务规则。回滚时恢复 `apps/web/src/app/globals.css`、`packages/ui/src/*`、本次涉及的页面/组件、文档和 `project-profile.yaml` 即可；迁移与互动后端保持独立。

## 下一步唯一优先项

**按 Backend-first 部署 `202610190001_community_engagement.sql`，确认 `wavekb_schema_version()` 返回 `202610190001` 后再发布 Next。** 之后用专用管理员/会员账号补积分商城与后台的真实登录态视觉验收。

---

## 2026-11-27 私人逐笔成交图表验收

- 范围：`/workbench/trades/[id]` 私人图表、逐笔成交无障碍列表、OpenAlgo 客户端适配层。
- 不涉及：成交备注编辑、指标/画图工具栏、公共策略分享、数据库迁移或部署。

| 检查 | 状态 | 证据 |
|---|---|---|
| 组件与适配层定向测试 | PASS | 39 项，覆盖成交语义、缺口带、聚合命中、键盘、双向定位、主题、resize 和销毁 |
| Web 全量单测 | PASS | `pnpm --filter @wavekb/web test`，159 个文件、1722 项测试 |
| Web 类型检查 | PASS | `pnpm --filter @wavekb/web typecheck` |
| Web lint | PASS | `pnpm --filter @wavekb/web lint` |
| Web 生产构建 | PASS | Next.js 16.4.6 编译、255 个静态页面与 standalone 产物完成 |
| Storybook 构建 | PASS | 密集成交、多头、空头、反手、缺失 K 线、移动端与暗色场景完成静态构建 |
| Light / Dark 语义色 | PASS | Chromium Storybook 实测成交标注前景与图表表面对比度，浅色 16.24:1，深色 14.36:1。单测覆盖站点深浅、配色和系统配色偏好变化 |
| Chromium 合成数据浏览器验收 | PASS | 1280px 点击画布上的 `+8` 展开八笔真实样本成交。390px 场景无整页横向溢出，缺口面板可展开查看 UTC 区间 |
| 键盘与非 Canvas 信息 | PASS | 逐笔列表保留精确时间、价格、数量、角色和掩码；方向键、Home、End、Enter、Space 可用 |
| 触控目标与焦点 | PASS（代码） | 交互控件至少 44px，选中态和 `focus-visible` 同时存在 |
| 真实登录态浏览器视觉复核 | NOT TESTED | 本任务未使用生产账号或真实交易凭据；上线前需在本人账户抽查一次 |
| 200% 缩放、读屏、Safari / Firefox | NOT TESTED | 需要独立跨浏览器人工验收 |

缺口带通过图表公开绘制接口叠加在压缩时间轴上，实际缺口起止时间在图下列出。无障碍列表保留所有逐笔成交。相邻聚合徽标在极宽缩放下可能重叠，逐笔列表仍可选中和定位对应成交。图表引擎失败时仍可查看交易事实、对账、极简复盘和 AI 复盘。

### 备忘录与图表工具

| 检查 | 状态 | 证据 |
|---|---|---|
| 私有备忘录、标签和附件 | PASS（自动化） | 覆盖切换成交、断网后保留草稿、失联保存重试、附件失败回撤及账号隔离 |
| 指标和画线 | PASS | Chromium 使用合成成交数据，经过模拟 API 保存 SMA、斐波那契回撤和艾略特调整浪，刷新后仍可操作 |
| 行情缺口、反手和手机布局 | PASS | Chromium 在 390px 与横屏宽度下核实成交完整、缺口可展开、页面无横向溢出 |
| 真实账号的附件与 Safari / iOS | NOT TESTED | 当前证据限于本地模拟与 Chromium，未使用线上交易凭据 |

---

## 2026-11-25 Binance 同步诊断验收

- 范围：交易工作台账户卡片、手动同步失败恢复、Binance 安全错误码投影。
- 不涉及：数据库迁移、凭证格式、同步账务算法、收益榜计算规则或运行时依赖。

### 自动化证据

| 检查 | 结果 | 命令/证据 |
|---|---|---|
| 全工作区类型检查 | PASS | `pnpm typecheck` |
| 全工作区 lint | PASS | `pnpm lint` |
| 生产构建 | PASS | `pnpm build`；255 个静态页面生成完成，独立服务器与静态资源准备完成 |
| Gateway 路由回归 | 10 PASS | `pnpm --dir ai-gateway exec node --test test/server-api.test.ts` |
| Gateway 新增错误码用例 | PASS | 代表性限流、交易权限、历史数据格式错误保留固定码，原始 cause 不进入响应 |
| Web 定向回归 | 24 PASS | `pnpm --dir apps/web exec vitest run src/lib/trading/exchange-errors.test.ts src/components/exchange-account-manager.test.tsx` |
| Web 全量单测 | 1665 PASS / 1 FAIL | 唯一失败为 Windows CRLF 下既有 service-worker offline shell 字节比较；与本次组件和错误翻译无关 |
| Gateway 全量单测 | 524 PASS / 59 FAIL | 53 项 Windows `unsafe_env_file`、6 项 `E_PLATFORM_UNSUPPORTED`；定向 Gateway 路由套件通过 |
| 根测试矩阵 | BLOCKED（Windows） | 84 项既有平台/部署脚本失败，另有 `braces` 补丁测试期望哈希与当前已跟踪 lockfile 哈希不一致；本次未修改 lockfile 或部署测试 |

### 账户卡片状态

| 场景 | 结果 |
|---|---|
| `active` 且存在 `last_error_code` | PASS；显示“同步异常”，不再显示“连接正常” |
| `error` 连接 | PASS；“立即同步”仍可用，“加入收益榜”不可用 |
| 有最后成功时间 | PASS；显示本地化“最后成功同步”时间 |
| 从未成功同步 | PASS（代码/单测）；显示“尚未成功同步” |
| 同步失败 | PASS；重新读取持久化连接状态并显示安全、可操作的 Binance 说明 |
| 同步失败且状态刷新也失败 | PASS；保留原始同步错误，不显示刷新过程中的私有错误 |
| 未知错误 | PASS；回退为通用说明，不回显未知输入或上游正文 |

### 视觉与可访问性

- 使用既有 `warning` 语义 Token、按钮、字段消息、边框、间距和圆角，没有新增颜色或依赖。
- 异常状态同时使用警告图标和“同步异常”文字，不依赖颜色单独表达。
- 错误说明、旧数据保留说明和最后成功时间始终可见，无需悬停；窄屏允许自然换行。
- 真实登录态生产浏览器检查：BLOCKED。当前本地浏览器会话未登录，未使用或查看用户 API 凭证；部署完成后需由账户所有者在真实失败连接上复核一次。

## 2026-11-27 公开策略图

| 检查 | 结果 |
|---|---|
| 分享弹窗和公开帖子使用同一图表组件 | PASS |
| 默认隐藏仓位和绝对盈亏，变更后重新预览并确认 | PASS |
| 桌面与手机宽度四种隐私组合、成交详情及无障碍文本 | PASS |
| 返回全部评论、按成交点讨论及统一社区帖子样式 | PASS |
| 类型检查、lint、单测、生产构建和 Storybook | PASS |
| 真实 iOS 设备、实际交易所账户及预发布环境 | NOT TESTED |

核对详情见[公开策略图验证记录](../verification/2026-11-26-public-strategy-sharing.md)。

## 2026-11-28 工作台每日盈亏热力日历

- 仅替换交易日历的展示。使用现有日盈亏与时区，不改变同步、金额口径、收益榜或分享权限。
- 盈利用成功绿，亏损用危险红；同月绝对值越大颜色越深。金额保留正负号，缺估值、零盈亏和不足 0.01 USD 的非零盈亏分开。
- 日历可供所有使用新版交易工作台的活跃会员查看；服务端登录与 UID 激活要求不变，仅显示本人数据。成交图表和分享仍由独立开关控制。

| 检查 | 状态 | 证据 |
|---|---|---|
| 前端单测 | PASS | 灰度门槛变更后，前端全量 1,826 项通过；补齐亚分金额展示后，工作台定向 9 项通过 |
| 类型、lint | PASS | `pnpm --filter @wavekb/web typecheck`、`pnpm --filter @wavekb/web lint` |
| 热力格文本对比（由主题 token 与底色计算） | PASS（计算） | 浅色最小 9.66:1、深色最小 7.17:1；非实际浏览器采样 |
| 320/390 CSS 像素移动布局 | PASS（模拟） | 独立无界面 Chromium + Storybook 样例，验证红绿深浅、无横向溢出、触摸选日显示完整金额及翻月 |
| 真实设备及已绑定的生产账户 | NOT TESTED | 样例使用虚构数据，无登录、凭证或真实成交信息 |
| 生产发布 | 待验收 | 生产只读冒烟会在专用账号登录后确认月度盈亏日历可见 |

## 2026-11-28 TradeX 实时行情与私有复盘

| 检查 | 状态 | 证据 |
|---|---|---|
| Binance USDⓈ-M 行情、分钟换柱 | PASS | 隔离 Chromium，公开历史请求返回 200，同一真实 K 线收到连续事件，随后换到下一分钟 |
| 推送中断与补齐 | PASS（本地） | 实际 WebSocket 强制关闭后恢复；浏览器测试省略初始历史的最后一根后观察到真实 Binance REST 补齐；单测覆盖重叠事件顺序 |
| 同柱成交、重合展开、切周期、390px | PASS（合成成交） | `node apps/web/scripts/verify-tradex-frame.mjs <chart-build-dir>`；两笔完全重合也可分别选中，切 5m 保留画线和指标。图源为真币安数据，标记为虚构成交 |
| 帧权限、分享预览和访客快照 | PASS（自动化） | 伪来源、失效会话和非验收 UID 被拒；默认不公开数量、绝对盈亏、私密备注；服务端快照并不随原私有记录变化 |
| 站点自动化回归、生产构建 | PASS（本地） | `pnpm test`：根 726、网关 660、前端 1,845、领域包 43、知识库包 6；`pnpm build` 成功；工作台 E2E 桌面和移动访客阻断各通过 1 项，已登录场景未配置而跳过 |
| 授权文件和对应源码包 | PASS（本地打包） | 干净提交的 `scripts/build_web.py --wavekb --release` 产出 `SOURCE.zip`；预览的源码说明返回 200。公开行情使用条款及生产部署配置未确认 |
| 真实验收 UID、实际成交备注保存、iOS 真机 | BLOCKED | 当前没有已配置的隔离验收站和授权测试成交；只读行情及自动测试不等于真实账户验收 |
| 全站发布 | NOT TESTED | 当前未发布。新入口及全员开关均默认关闭；先完成上行实测，再开放 |

## 2026-11-29 工作台账户管理回归

| 检查 | 状态 | 证据 |
|---|---|---|
| 原验收中断 | FAIL（修复前） | 生产作业 `46231785124` 及隔离 Chromium 均复现浮窗/固定页头拦截「管理交易账户」点击 |
| 正常关闭浮窗后完成剩余验收 | PASS（隔离） | `e2e-ui/workbench-account-management.spec.ts`；复用真实工作台及浮窗样式，覆盖默认打开和已经关闭两种状态、五个平台、三个私人入口及 390px 无横向溢出 |
| 全量测试、前端类型和改动文件 lint、Storybook 构建 | PASS（本地） | `pnpm test`、`pnpm --dir apps/web typecheck`、定向 `eslint`、`pnpm --dir apps/web storybook:build` |
| 新版生产登录验收 | NOT TESTED | 隔离样例不接生产；部署仍需要原有登录验收和失败自动回滚。未改工作台、聊天、权限和交易数据的生产代码 |

## 2026-11-29 学园都市界面独立候选

| 检查 | 状态 | 证据 |
|---|---|---|
| 界面范围 | PASS | 基于生产 SHA `3df6b36`，仅首页引文、工具页、社区显示名与入口，以及既有导航新增「工具」。原有导师、会员与发布路径保留，数据库标识及旧社区链接不变。 |
| 单测、类型、lint、构建 | PASS | `pnpm test` 根套件 726 PASS / 2 SKIP；Web 1,848 PASS、Domain 43 PASS；`pnpm typecheck`、`pnpm lint`、`pnpm build` 通过。 |
| 桌面与移动浏览器 | PASS（隔离） | Chromium 10/10，首页全文、四板块、工具六个链接的 1/2/3 列、焦点、导师入口、注册/会员返回路径及无效社区 404。首次未配置 Supabase 时原有社交浮层导致浏览器报错；使用仅指向回环的测试占位配置复验，无生产账号。 |
| 生产发布与真实账号 | NOT TESTED | 未发布，尚需远程 CI 和生产门禁；不触发后端迁移或支付发布。 |

## 2026-11-29 个人中心快捷入口

| 检查 | 状态 | 证据 |
|---|---|---|
| 本人可见、他人不可见 | PASS（单测） | `pnpm test:web src/app/member`，19 项通过。本人 UID 页和编辑资料页显示入口；访客、其他会员与不匹配资料不显示个人导航。 |
| 既有入口与业务边界 | PASS（本地） | 仍使用知识库、社区、工具、现有订阅目录及我的会员共五个路由；不改首页、公共导航、原 VIP 入口、权限、订单、支付或数据库。未加入线上尚不存在的 `/courses` 链接。 |
| 键盘、触控、明暗和布局 | PASS（隔离 Chromium） | `pnpm --filter @wavekb/web exec playwright test -c playwright.ui.config.ts membership.spec.ts -g 'personal-center VIP entry'`，24 项通过，覆盖 375 / 812 / 1440 CSS 像素、明暗外观及四种视图。验证了 Tab 顺序、主要链接高度至少 44px、无横向溢出、无付款写入。 |
| 类型、lint、根测试和生产构建 | PASS（本地） | `pnpm typecheck`、`pnpm lint`、`pnpm test` 和 `pnpm build`，前端全量 1,852 项通过。Windows 跳过 6 组仅支持 POSIX 的根测试，等待远程 Linux 发布门禁。 |
| 真实账号及线上版本 | NOT TESTED | 当前结果为隔离样例及本地构建；需生产版本与已登录页面只读验收。 |
| 320px、200% 缩放、实测页面对比度、读屏与其他浏览器 | NOT TESTED | 复用既有 Button 及语义色；没有把复用或 Chromium 用例当作专项实测。 |

## 2026-11-29 共用 Logo 与默认深蓝

| 检查 | 状态 | 证据 |
|---|---|---|
| 用户原图 | PASS | 页头和页脚共用原 PNG；SHA-256 `47e35e4fb9f0942a0a6701040a49dd306694b868bd4d15c4082ac95375825215`。浏览器与 Apple 图标从原图晶塔区域生成，原图没有重绘。 |
| 首屏与偏好 | PASS | 单测验证无设置和无效设置默认为深色，既有明亮、深色和跟随系统偏好保持原值。Chromium 桌面和 320px 手机均从浅色系统默认进入深蓝，也能手动切换明亮并刷新保留。 |
| 真实页面与窄屏 | PASS（本地 Chromium） | `navigation.spec.ts` 的品牌与外观用例 4 项通过。页头、页脚 PNG 都成功解码；访客登录按钮保持单行且在视口内；`/icon/192` 返回 PNG。 |
| 类型、lint、单测、生产构建 | PASS（本地） | `pnpm typecheck`、`pnpm lint`、`pnpm test`、`pnpm build`，前端 1,858 项通过。构建使用回环占位配置；仓库保留原 Windows 平台跳过规则。 |
| 范围 | PASS | 共用页头页脚、站点图标、初次默认外观与本人快捷入口；不切换导航目标、不改变支付、账户数据、权限或数据库。 |
| 线上版本、PWA 已安装图标缓存、读屏和正式对比度测量 | NOT TESTED | 等待生产发布；浅色操作系统的浏览器工具栏和安装启动页仍沿用旧系统/PWA 配色。 |

## 2026-11-29 学园都市完整候选版

| 检查 | 状态 | 证据 |
|---|---|---|
| 共用外壳和保留路径 | PASS（隔离 Chromium） | 126 项导航、明暗和版面用例；另 8 项阅读放大、键盘和访客 TradeX；覆盖 320/390/768/1440。手机与普通顶栏各四项，课程只在桌面保留专用左栏。 |
| 课程选择与可达性 | PASS（本地） | 15 项定向单测、11 项 Chromium；验证同一张卡选 0/1/2 名导师、封面/介绍不变、报价及目标同步、320px 键盘操作。方案基础价不冒充最终结算报价。 |
| 课程后台与权限 | PASS（本地） | 11 项后台定向测试、6 组后台视口/明暗、4 组授权／拒绝外壳浏览器检查；数据库权限、课程自有封面和版本冲突测试通过。 |
| 支付边界和迁移 | PASS（隔离） | 7 条迁移同一事务；托管付款开启或刚关闭时拒绝更新；模拟末尾失败后整个迁移回滚；正确课程、导师和方案才可新下单；课程下架后旧声明仍可按原记录恢复。未尝试真实付款。 |
| 离线 | PASS（本地） | 独立 HTML 与服务工作线程兜底内容相同；65 项服务工作线程测试；无脚本恢复、无额外请求、320px 和原外观偏好保留。缓存规则不变。 |
| 本机测试 | PASS | `pnpm test`：根 748 PASS / 2 SKIP，Web 1,994 PASS，Gateway 664 PASS；几个仅支持 POSIX 的根套件按项目规则在 Windows 跳过。 |
| 本机类型、lint 和正式构建 | PASS | `pnpm typecheck`、`pnpm lint`、`pnpm build` 均通过。正式构建包含 `/courses`、`/admin/courses`、`/mentors/[id]` 及会员页面；使用回环占位配置，不接生产订单。 |
| 收款配置只读核对 | PASS（生产旧版） | 钱包公网接口报告购买可用，TRC20、BEP20 启用且有地址，钱包 Edge 的 OPTIONS 返回 200。未发送实际交易。 |
| 生产切换 | BLOCKED | 线上 Web 仍为 `76e3c6d`，数据库仍为 `202611270005`；导师结算 Edge 缺失（只读探测 404）。需用已授权的 Supabase 控制台核实备份并发布该函数。未对生产写入。 |
| 生产真实账户、Safari/Firefox、收款和退款实付 | NOT TESTED | 需完整切换后进行线上只读及授权账户验证；不在生产放置演示订单，不做真实测试付款。 |

### 远程浏览器回归复查

| 检查 | 状态 | 证据 |
|---|---|---|
| 首轮远程验收 | FAIL（修订前） | [作业 46266563861](https://github.com/whan29032-byte/wavekb/actions/runs/46266563861)：215 项通过、10 项失败。旧断言仍要求“课程”出现在手机顶栏、打开菜单时直接跳到“订阅”、展示已移出主导航的入口，与确认过的四项公开导航不符。 |
| 修订后的目录及通用导航检查 | PASS（隔离 Chromium） | `pnpm --filter @wavekb/web exec playwright test --config=playwright.ui.config.ts academy-commerce.spec.ts reliability.spec.ts --retries=0 --reporter=line`：31 项通过。核实 320/390/768px 的四项链接、实际顺序、课程入口、当前项、Tab 遍历及 Escape 焦点返回；也保留桌面课程侧栏检查。只改测试，未改页面、权限或支付实现。 |
| 修订版远程全量复验 | PASS | [作业 46271092766](https://github.com/whan29032-byte/wavekb/actions/runs/46271092766)，提交 `830bb9013`。Linux 全量、浏览器样例与真实独立构建访客验收均通过。 |
| 生产切换 | BLOCKED | 仍须验证可恢复的加密备份，部署缺失的导师结算 Edge。下一版的备份工作流还需其独立合成恢复验证。 |

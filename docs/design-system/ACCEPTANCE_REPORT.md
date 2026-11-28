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

---

## 2026-11-27 课程目录与封面编辑验收

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| 课程目录与选中方案 | PASS | Web 单测 1,745/1,745，Domain 单测 43/43。覆盖空目录、读取失败、默认图、封面失效、选中方案及登录后返回。 |
| 权限与导师服务流程 | PASS | PGlite 11/11，覆盖导师方案、封面存储权限、版本标记和导师订单生命周期。 |
| 布局与键盘 | PASS | 构建版 Storybook 的 Chromium 验收 7/7，覆盖 320、390、768、1024、1280、1440px 和封面编辑器。对照视觉基准复核了 320px 和 1440px 截图。 |
| 应用构建与静态分析 | PASS | 工作区 typecheck、lint、生产构建、Storybook 构建通过。独立服务器的课程页空态及默认封面返回 HTTP 200。 |
| 真实登录态和 Supabase 上传 | NOT TESTED | 当前验收使用本地数据库和浏览器模拟数据。 |

Web 全量单测采用 Git 索引中的 LF 资源字节及 6 个并行 worker。Windows CRLF 会触发既有 service-worker 字节断言。

---

## 2026-11-27 学园都市商业入口与年度会员验收

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| 会员、课程、导师及支付数据库 | PASS | `node --test` 运行对应 membership、course、mentor 和 admin payment 相关套件：217 PASS、1 SKIP。PGlite 重现已启用旧标记时拒绝新 Stripe 开单、旧会话回读/核验/退款、同用户同档位全空会话不阻断钱包、部分或完整绑定仍阻断同档位重叠购买，以及双 USDT 网络开单。 |
| 类型、lint、生产与预览构建 | PASS | `pnpm typecheck`、`pnpm lint`、`pnpm build`、`pnpm storybook:build`。 |
| Web 全量单测 | PASS | `pnpm test:web --maxWorkers=6`，165 文件、1,776 个用例全部通过。 |
| 窄屏与专项交互 | PASS | Storybook Chromium 186/186，其中 320/390/768/1280/1440/2007px 有 18 个首屏案例；覆盖年度价格、TRC20/BEP20、已支付/异常/未知回执、课程切换和菜单恢复焦点。独立 Next 测试夹具 8/8：订阅页不展示目录，导师页保留目录。 |
| 批准参考与对比度 | PASS | 见根目录 [design-qa.md](../../design-qa.md)；三张 2007×783 对照，320px 权益文字最小 6.39:1。 |
| 根测试矩阵 | BLOCKED（Windows 基线与分支发布契约） | Task 6 最后一次全量根测试的 Node 阶段 739 PASS / 83 FAIL / 3 SKIP。83 个失败名均已出现在分支内 Task 2，但不是全部来自原始基线：`tests/reward-lottery-release.test.mjs` 在原始分支基点 `be3095c` 通过，在当前分支失败。reading-images 的 CRLF 断言在生成文件为 LF 时通过。根脚本遇到失败即不进入递归包测试，Web 全量单独通过。 |
| 生产发布自动化 | BLOCKED | 后端 workflow 与 release preflight 仍只识别 `202611260001`，无法按序应用或核验本分支 001–005。发布契约失败已实测；未修改工作流、preflight 或测试。需独立授权完成发布集成后再部署。 |
| 已认证的生产、真实付款与跨浏览器 | NOT TESTED | 本地模拟数据、PGlite 和 Chromium 验收。没有实际付款、导师转账、生产订单或部署。读屏、200% 文字缩放、Safari 与 Firefox 未在本轮验证。 |

可见品牌已覆盖登录/注册、管理、账户、知识与研报、隐私与条款、离线、社区 404 和元数据。路由、域名、包名、事件/缓存键和数据库标识保持兼容。

发布集成与实际部署必须独立授权。未来集成应先发布只读历史导师托管会话的 `mentor-checkout` Edge（否则旧代码可能在注册数据库前调用 Stripe），再按编号应用 `202611270001` 到 `202611270005`，确认 schema marker 为 `202611270005` 后发布 Next。确认两个 USDT 网络的有效配置及历史 Stripe webhook/退款接续；被 004 停用的非规范导师收款方式需由有权限的人重新配置。回滚 Web 只能回滚界面：不要撤回迁移、开启新 Stripe 或覆盖已写入的订单／权益；数据库需单独评估前滚修复。APP 与已应用迁移必须同时支持原快照。

### 审核后本地复核

定向 Web 462/462；PGlite 57/57；Chromium 钱包与课程 24/24、三页 320/2007px 6/6；typecheck、lint 和 Storybook 构建通过。以上为审核修复复验，不替代生产发布契约。

- 钱包关停、待核验或暂无法读取时，已发布年付卡片及不抵扣条款仍可见；禁用卡片，隐藏网络和新开单，不影响原订单的核对。
- 002/005 同一账户与原报价精确重放已开出的历史月度钱包订单；新建月度订单仍拒绝。只有服务端明示拒绝且再次核对本人无原单时，才清除相符的本地标记。模糊/失败回执保留原请求。
- 课程列表、导师目录和详情使用同一可购买规则：已上架且为 USDT；旧非 USDT 方案不再作为可购买课程，也不删除历史行。
- 仍生效的历史自定义授予可贡献数值上限，但不产生 VIP/SVIP 标记；不合格账号仍是零额度、无折扣。

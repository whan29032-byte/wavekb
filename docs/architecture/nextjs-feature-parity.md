# WaveKB 旧站 → Next.js 功能对照

本清单是生产切流的验收门槛，不以“页面能打开”代替功能完成。状态分为：

- **已迁移**：Next.js 中已有等价的数据读写、权限与失败处理。
- **自动验证**：已有单元、构建、匿名 Playwright 或专用账号真实写入测试。
- **上线验收**：必须在 UCloud 预览或正式域名上使用真实后端完成。

## 功能矩阵

| 旧站能力 | Next.js 入口 / 实现 | 当前状态 | 上线验收 |
| --- | --- | --- | --- |
| 首页、六个社区板块（含视频分享） | `/`、`/community/[board]` | 已迁移；非法板块 404 有 E2E；YouTube 同步进入视频分享 | 六板块列表可读 |
| 帖子浏览、点赞与点赞积分 | `PostCard`、`PostEngagement`、`post_engagement` | 已迁移；PGlite 计数、权重与点赞积分隔离测试 | 真实账号点赞与作者积分到账 |
| 161 条知识、搜索、原书证据 | `/knowledge`、`/knowledge/[id]` | 已迁移；构建期生成 161 条，搜索 E2E | 随机抽查正文与图片 |
| 邮箱与 UID 登录 | `/login`、服务端登录代理 | 已迁移；凭据错误与回跳已验证 | 专用账号登录/退出 |
| 注册邮箱验证码、设置密码 | `/register` | 已迁移；表单/错误映射单测与匿名 E2E | 收取真实验证码并注册测试账号 |
| 找回密码 | `/recover` | 已迁移；匿名 E2E | 真实恢复邮件与新密码登录 |
| 随机 UID / 候选 UID / 激活 | `/activate-uid`、UID 选择代理 | 已迁移；代理匿名拒绝与解析单测 | 新账号完成 UID 激活 |
| 简易发帖、编辑、删除、本机草稿 | `PostComposer` | 已迁移；专用账号完整生命周期 E2E | 真实生产写入并清理 |
| 多图选择、拖放、粘贴、失败清理 | `PostComposer`、`client-repository` | 已迁移；图片真实上传/删除 E2E，失败清理单测 | 9 图、格式/体积边界抽查 |
| 专业分析发布器 | `PostComposer`、`research-catalog` | 已迁移；结构编译单测，专用账号 E2E | 五板块分别保存结构化正文 |
| YouTube / X 引用 | 帖子编辑器与详情页 | 已迁移；两类链接均在真实发帖 E2E 验证 | 外链打开且无开放重定向 |
| YouTube 授权同步视频帖 | `youtube_commit_page`、视频分享板块 | 已迁移；同步函数与板块迁移测试 | 真实频道同步到视频分享 |
| 公开 TradingView 图表 | 专业发布器与帖子详情 | 已迁移；域名、符号、周期单测，专用账号 E2E | 图表 iframe 正常加载 |
| 评论、回复、删除自己的评论 | `PostComments` | 已迁移；专用账号新增、刷新、级联清理 E2E | 评论与回复各一条 |
| 评论头像与图片 | `PostComments`、`post_comment_images` | 已迁移；头像渲染组件测试 | 上传 4 图并刷新可见 |
| 公开个人主页、关注 | `/member/[uid]` | 名片、公开偏好、UID 复制与帖子列表 | 访客登录回跳，本人发帖与私有统计隔离 |
| 资料、头像裁切、封面、铭牌 | `/member/profile` | 已迁移；组件 Storybook | 上传后刷新与旧文件清理 |
| UID 查找、好友请求、接受/拒绝 | `/friends` | 已迁移；私有路由 E2E | 两账号完整请求流程 |
| 好友在线状态 | Supabase Realtime Presence | 已迁移 | 两浏览器在线/离线切换 |
| 会话、未读、消息收发 | `/messages`、`/messages/[id]` | 已迁移；私有路由 E2E | 两账号实时收发与已读 |
| 快捷表情、自定义表情 | `MessageThread` | 已迁移；MIME、大小、消息令牌单测 | 上传、发送、删除 GIF/WebP |
| 截图粘贴/拖入消息框、提示音 | `MessageThread` | 已迁移 | 桌面浏览器手工验证权限与声音 |
| 私人复盘/日记/草稿、软删除 | `/workbench`、`/workbench/entries/*` | 已迁移；组件 Storybook | 新增、修改、恢复失败提示 |
| 私密图片与公开副本隔离 | `PrivateEntryEditor` | 已迁移；公开副本不复制私密字段 | 检查 Storage 与公开帖子负载 |
| 私人 TradingView 导入/导出/预览 | `PrivateEntryEditor` | 已迁移；解析与恶意域名单测 | JSON 往返与主题/周期 |
| 11 步研究工作台 | `/workbench/analysis/[id]` | 已迁移；计算器单测与 Storybook | 保存每一步并重新打开 |
| 最大回撤、硬规则、风险收益 | `analysis-calculators` | 已迁移；数值与规则单测 | 用固定样例对照旧站结果 |
| AI 候选分析、任务轮询 | 工作台 AI 操作 | 已迁移；代理白名单单测 | 配置模型后跑通任务 |
| 用户 BYOK 模型、默认模型、轮换密钥 | `/workbench/ai` | 已迁移；密钥不回显 | 新建、设默认、轮换 |
| 订阅和会员方案 | `/subscribe`、`/membership` | 旧目录 `/membership/plans` 保留，个人订单需登录 | 查看权益、登录后回到所选方案 |
| 导师目录、方案与人工付款声明 | `/subscribe?tab=mentors`、`/mentors/*` | 旧目录 `/mentors` 保留，导师详情沿用原地址 | 下单、声明、确认到账 |
| 课程与授课导师 | `/subscribe?tab=courses` | 保留 `/courses`，课程与导师在订阅内切换 | 切换课程、选择授课导师、保留下单参数 |
| 辅导权益、周额度、双方消息 | `/tutoring/*`、`/mentor/manage` | 已迁移 | 学员提问、导师回复、额度变化 |
| 签到、积分、商城、兑换、铭牌、排行 | `/rewards` | 已迁移；组件 Storybook | 签到幂等、兑换与佩戴 |
| 商品/抽奖自定义图片与卖点 | `AdminRewards`、`AdminRewardLottery`、`reward-images` | 已迁移；上传、预览与前台展示 | 上传图片并确认前台显示 |
| 后台用户、UID、角色、封禁、禁言 | `/admin/users` | 已迁移；代理白名单/匿名拒绝 E2E | 管理员操作与审计落库 |
| 后台首页推荐目录 | `/admin/directory` | 已迁移；组件 Storybook | X/Discord 新增、排序、下架 |
| 后台积分与导师治理 | `/admin/rewards`、`/admin/mentors` | 已迁移；组件 Storybook | 库存、退款、权益联动 |
| 后台审计 | `/admin/audit` | 已迁移 | 筛选且无法在前端删除 |
| AI 仪表盘与平台备用供应商 | `/admin/ai` | 已迁移；路径白名单单测 | 网关指标、加密密钥录入 |
| 深浅模式、五套主题、自定义强调色 | 全站头部“网站外观” | 已迁移；存储值校验单测 | 亮/暗、桌面/移动视觉抽查 |

`post_bookmarks` 与 `post_reports` 在旧仓库中只有数据库与 repository 方法，旧 UI 没有用户入口，因此不作为“已上线旧功能”计入切流阻断项；数据表和 RLS 继续保留，不删除。

## 切流前硬门槛

1. `pnpm typecheck`、`pnpm lint`、`pnpm test`、生产构建和 Storybook 构建全部通过。
2. Playwright 桌面与移动匿名路径全部通过。
3. 专用账号在 UCloud Next 预览完成：登录 → 简易发帖 → 图片/外链 → 评论 → 专业编辑/TradingView → 删除 → 退出；测试内容和文件被清理。
4. Nginx 配置先备份并通过 `nginx -t`，切换后验证首页、知识、五板块、登录、健康检查和真实发帖。
5. 保留旧静态目录、上一版 Next release 和一条命令回滚；任何健康检查失败立即恢复。

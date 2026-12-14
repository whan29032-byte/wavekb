# 学园都市组件契约

共享组件位于 `packages/ui/src`；站点专属组合组件位于 `apps/web/src/components`。新增 UI 先复用这里已有的组件和 Token，不要平行造一套。

## AcademyBrand

- `apps/web/src/components/academy-brand.tsx` 提供页头、页脚与管理后台共用的首页链接，名称为「学园都市首页」。矢量晶塔和文字组成同一个键盘焦点，点击区至少 44 × 44px。
- 桌面默认显示 40px 晶塔与两行中英文。品牌链接可用宽度小于 9.125rem 时收起英文，小于 7.5rem 时只留晶塔。由容器宽度决定显示内容，目录、登录或菜单可以占用更多空间。
- 颜色跟随页面主题。首页使用冰蓝晶塔，浅色和深色内页使用主题的 `--info` 和 `--foreground`。浏览器图标、安装图标与分享卡片仍保留原始图像。

## Button

- 位置：`packages/ui/src/button.tsx`
- 变体：`primary`、`secondary`、`soft`、`outline`、`ghost`、`danger`
- 尺寸：默认 44px；`small` 36px；`large` 48px；`icon` 44×44
- 状态：default / hover / active / focus-visible / disabled；支持 `asChild` 包装 `Link`
- 形状：沿用首页的胶囊半径。共享主按钮颜色随主题变化。
- 规则：主要动作只用一个 primary；危险动作必须有明确动词和二次确认；加载中禁止重复提交（调用方设置 `disabled` + 文案）。

## Field 系列

- 位置：`packages/ui/src/field.tsx`
- `Field`、`Label`、`Input`、`Textarea`、`Select`、`FieldMessage`、`FieldHelp`
- 控件：44px 最小高度、8px 半径、focus ring、`aria-invalid` 红色边框与 ring、read-only 次级底色
- 规则：Label 必须绑定控件；占位符不能代替 Label；错误消息说明原因和恢复动作；帮助文本使用 `FieldHelp`，不与错误混用。

## Card

- 位置：`packages/ui/src/card.tsx`
- 变体：`panel`（默认，`shadow-xs`）、`subtle`、`interactive`
- 内边距：`none` / `sm` / `md` / `lg`
- 半径：`card`（12px）/ `panel`（16px）
- 规则：可点击卡片使用 `interactive`，保证 hover 边框/阴影但不改变布局；不要把整页所有区块都做成浮起卡片。

## Badge

- 位置：`packages/ui/src/badge.tsx`
- 变体：`neutral`、`primary`、`success`、`warning`、`danger`、`outline`
- 规则：徽章表达状态或分类，不替代正文；状态必须同时有文字，不只用颜色。

## PageHeader

- 位置：`packages/ui/src/page-header.tsx`
- 组成：eyebrow、icon、title、description、actions
- 规则：页面只用一个 `h1`，与首页、登录、课程和管理页共享 `type-editorial` 衬线标题。eyebrow 使用短英文分类或明确中文短语，操作区在宽屏靠右，放不下时换行。社区标题与发帖按钮优先保持同行。

## 导航

- `SiteNavigation` 使用 `usePathname` 标记当前页。主导航依次为知识库、社区、工具、订阅。课程与其他订阅内容使用相同顶栏。
- `HomeSearchLink` 与 `HomeSearchDialog` 复用首页的公开知识库搜索。内页在 64rem 起提供入口，知识库首页保留页内搜索。点击普通结果或按 Escape 可关闭弹窗。脚本加载前由链接直达知识库。
- `CommunityBoard` 在宽屏并列展示帖子和规则练习。`BoardNavigation` 使用板块链接，`BoardPicker` 列出各板块发帖入口。筛选只作用于当前页上传配图的帖子，切页和换板块时重置。导航、选课及订阅页面根据内容区实际可用宽度和根字号换行。
- `SubscriptionShell` 统一三个订阅栏目的标题、链接和当前状态。会员方案使用 `/subscribe`，导师辅导使用 `/subscribe?tab=mentors`，课程使用 `/subscribe?tab=courses`。个人订单和辅导会话保留各自的登录回跳。旧目录共用对应栏目，顶栏用 `aria-current="location"` 标记所属入口。
- `MobileNavigation`：移动端菜单，点击链接后关闭；Escape 关闭并返回触发按钮。
- `AdminNavigation` 在 64rem 起显示常驻侧栏。窄屏默认收起，展开后可用 Escape 收起并回到菜单按钮。当前后台页面使用 `primary-selected` 背景。
- 规则：所有导航项至少 44px 高；当前项有 `aria-current="page"`；图标仅装饰时 `aria-hidden`。

## 个人资料

- `PersonalCenterShortcuts` 在个人中心本人视图显示三个入口，与会员页面共用订单地址。编辑页保留会员入口，访客视图没有私人快捷入口。
- `LearningShelf` 只在本人视图读取 `ReadingPin` 保存的本地清单，支持直接打开具体书页。旧收藏缺少总页数时只显示原有标题。进度条旁直接标明当前页和总页数。
- `MemberProfileView` 将公开帖子和本人的研究记录分区。在宽屏下并排展示，手机端可由研究记录锚点到达私人统计。
- `ProfileCard` 同时用于主页和编辑预览。公开页使用 `ProfileUid` 复制纯数字，预览不写入剪贴板。`Nameplate` 的 `featured` 模式用于名片与样式预览，`compact` 模式用于内容列表。
- `ProfileSettings` 先展示编辑和预览，后展示铭牌、会员管理、频道同步。更换头像或背景可在提交前撤回。结果未确认时保留当前输入，避免重复提交。

## 站内功能图标

`SiteGlyph` 和 `SiteGlyphBadge` 位于 `apps/web/src/components/home-glyph.tsx`。图标使用同一套 24px 矢量线稿和当前主题色。社区版块、书架、工作台、研报、收益榜及积分商城按实际功能复用对应图标。翻页、关闭和平台品牌继续使用熟悉的通用符号。独立图标按钮由按钮本身提供可访问名称。

## 站点组合组件

| 组件 | 规则 |
|---|---|
| `ReadingShortcut`、`ReadingShelf` | 首屏的阅读链接在有收藏时指向最近一项。清单位于主图下方，最多三项。只有主动保存的公开图书才会更新有效页码。 |
| `WaveCaseLink` | 首页图解可用方向键切换原图、标浪与验证。完整题页共用数据和标注。 |
| `HomeSearchLink`、`HomeSearchDialog` | 共用站内知识库检索。支持快捷键、Esc 关闭和无脚本链接。 |
| `BookPreview` | 窄屏单页、宽屏双页。跳转、重试和进入正文沿用原书对应页码。 |
| `ReadingOptions` | 原书正文的大字与原换行只作用于当前页面。切换时保持正在阅读的位置。 |
| `ChapterLinks` | 第 11 版共用八章正文页码。宽屏显示当前章节并固定目录，窄屏放入页码导航。滚动时同步 `aria-current`。 |
| `HomePostLink` | 在最近讨论旁发帖先选板块，关闭后焦点回到触发链接。禁用脚本或新标签打开时保留原有思路分享直达路径。 |
| `PostCard` | 板块内用一个详情链接包裹标题、摘要、配图，作者和参与讨论单独可达。首页精简模式只显示本次查询已有的板块、日期和内容。 |
| `PostComposer` | 编辑和预览共用一份草稿。新图可调序，已有图保留原顺序。预览期间不提交，外链不加载第三方嵌入。 |
| `PostReading`、`ResearchBody` | 正文与编辑预览共用排版。带图表、媒体或追踪记录的长帖在宽屏显示固定目录，窄屏使用横向锚点，普通短帖保留单栏。图片区可放大，正文保留单换行与小数。研究帖对照首选与备选、成立与失效条件。普通读者只看到有记录的追踪区。 |
| `PostEngagement` | 浏览数与点赞按钮；不能给自己的帖子点赞；未激活 UID 显示原因 |
| `PostComments` | 回复仅跳转到同帖本页可见的原评论。允许分次添加最多 4 张图片，每张最多 5 MB，完整显示缩略图。取消回复保留草稿。本人删除评论前需确认。 |
| `EmptyBoard` | 说明原因、给出下一步动作；未连接 Supabase 时明确提示配置 |
| `DirectoryGroup` | 外链卡片，显示来源平台、名称、摘要和外部箭头 |

## Academy 商业组合

会员订单根据卡片可用宽度排列金额、时间和收款信息。窄屏允许地址和交易哈希换行，金额保留接口精度。积分中心使用页内锚点，切换区域时保留当前加载状态。

| 组件 | 契约 |
| --- | --- |
| `AcademyPageShell` / `AcademyCatalogShell` | 页级唯一标题、背景和 USDT 网络栏；右侧景观留空，在 320px 仍有效重排 |
| `MembershipPlanCard`、`MembershipPlanSelector` | 公开目录并列展示两档年费、每日额度和导师折扣，空间不足时改为单列。登录页仅在回跳路径明确匹配某个年度方案时提示档位。钱包使用紧凑原生单选卡，依据外层可用宽度排版。 |
| `MembershipWalletSummary`、`WalletInvoice` | 订单摘要展示基价和所选网络。原订单优先，待转账时分别复制完整金额和地址。核验期间主动展开才可修正哈希。已付款仅展示匹配订单编号的权益时段，账户实际等级独立读取。 |
| `MentorCheckout`、`MentorPaymentSummary` | 宽屏左侧选择服务，右侧核对服务端报价和网络。地址核实后提供备注及声明操作。有原付款待核对时优先展示原单，仅可展开比较其他方案。 |
| `AcademyNetworkBadges` | 显示 USDT TRC20 / BEP20；徽章是说明，不是网络选择控件 |
| `CourseCatalog` | 宽屏提供课程与导师列表，小屏使用选择器。地址中的 `course` 和 `offer` 必须与已发布目录匹配。返回时按原方案恢复焦点与滚动位置，方案失效时提示重选。切换导师时更新周期、次数、价格、接单状态和详情链接，并由同一个状态区播报。未开放或待核实时可进原有详情查看。 |
| `MentorAcademyCatalog` | 目录展示导师、专长、语言、起价对应的服务名称、周期与提问次数，并列出至多两项其他服务。服务端仅查询有效收款方式是否存在，失败时提示核实。管理员可分别查看展示状态、已上架方案数与收款状态。 |
| `SubscriptionShell`、`MentorPaymentStatus` | 会员和辅导保留独立订单链接及登录返回地址。已确认的付款声明按本人的订单和权益匹配会话，找不到对应关系时转到本页辅导列表。 |

## 状态覆盖

| 状态 | 覆盖要求 |
|---|---|
| Default / Hover / Pressed | 按钮、表单、导航、卡片 |
| Selected | 导航、主题选择、分段控件 |
| Focus-visible | 所有可交互元素，3px focus ring |
| Disabled | 控件和按钮，保留可理解原因 |
| Loading | 提交类按钮使用明确“正在…”文案并禁用 |
| Success / Error | 表单、兑换、发布、删除、上传 |
| Empty | 列表和板块说明原因与下一步 |

## 交易收益榜与复盘

- `TradingRankings` 接收公开字段。`null` 表示读取失败，空数组表示没有可展示的账户。搜索和排序只作用于本次返回的记录，原始名次由后端决定。金额用十进制字符串比较，统一展示 USDT。手动刷新前的名次表只驻留在本页面。
- `TradingWorkbenchDashboard` 使用现有授权接口。范围、平台、账户、时区和刷新次数共同标识当前请求。请求失败提供重试，用户变化时重建视图。账户管理保持原有会话和草稿隔离。
- `PortfolioChart` 支持鼠标、手指和键盘，可以用方向键逐点查看，Home 和 End 跳至首尾。数值、时间和单位同时呈现，读屏可读出当前值。展开「快照明细」后按时间倒序列出快照。
- `TradeReviewList` 先展示 12 笔，继续查看时将焦点移至第一条新增记录。进入「待复盘」清除冲突的搜索条件并聚焦到列表区域。`Attribution` 按品种、平台、账户、方向或时段展示，盈亏有正负号。

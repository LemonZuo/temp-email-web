# Temp Email Web — 重写计划

基于 `cloudflare_temp_email` 现有 Worker 后端接口（不改后端），用全新技术栈重写全部前端页面。

- **技术栈**：Vite 8 + React 19 + TypeScript + Tailwind CSS v4 + shadcn/ui（radix-nova 风格）
- **路由/状态/数据**：react-router 8 · zustand · @tanstack/react-query
- **其它**：sonner（提示）· lucide-react（图标）· postal-mime（邮件解析）· DOMPurify · Tiptap（富文本写信）· recharts（统计图）
- **上游基线**：`cloudflare_temp_email` 提交 `a40a6b0`（`refactor: extract shared mail parser (#1251)`，v1.15.0，DB schema v0.0.11），之后的上游同步记录见 [docs/UPSTREAM.md](./docs/UPSTREAM.md)
- **视觉风格**：类 Gmail / Outlook 三栏布局（侧边导航 + 邮件列表 + 阅读区），移动端自动折叠
- **范围**：邮箱主页 + 用户中心 + 管理后台 + 兑换码 + Telegram 小程序，全部覆盖
- **兼容性**：沿用旧前端的 localStorage key（`jwt` / `userJwt` / `adminAuth` / `auth` / `LocalAddressCache`），替换部署后用户无需重新登录；保留 `/user/oauth2/callback`、`?jwt=`、`?mail_id=` 等入口

状态标记：✅ 完成 · 🚧 进行中 · ⏳ 待开始

---

## 阶段 0：项目初始化

| # | 任务 | 状态 |
|---|------|------|
| 0.1 | Vite + React + TS 脚手架、git init | ✅ |
| 0.2 | Tailwind v4、`@/` 路径别名、开发代理（`DEV_PROXY_TARGET`） | ✅ |
| 0.3 | shadcn/ui 初始化 + 约 40 个基础组件（修正生成代码的 `cn` 导入问题） | ✅ |
| 0.4 | 安装依赖：router / zustand / react-query / postal-mime / tiptap / recharts 等 | ✅ |

## 阶段 1：基础层（主线程负责）

| # | 任务 | 文件 | 状态 |
|---|------|------|------|
| 1.1 | 工具库：运行时配置、安全请求头、指纹、SHA-256、日期格式化、过期时间、JWT 解码、剪贴板 | `src/lib/*` | ✅ |
| 1.2 | 邮件解析（postal-mime）、发件箱解析、远程图片拦截、回复/转发草稿 | `src/lib/mail-parser.ts` 等 | ✅ |
| 1.3 | 状态：鉴权（兼容旧 key）、偏好设置、全局设置、写信草稿 | `src/store/*` | ✅ |
| 1.4 | i18n：组件就近定义 zh/en 文案 + 公共文案兜底 | `src/i18n/*` | ✅ |
| 1.5 | API 客户端：鉴权头、401 弹窗、access token 过期自动刷新重试、JWT 续期 | `src/lib/api.ts` | ✅ |
| 1.6 | 通用组件：确认框、复制按钮、页面骨架、分页、密码框、空状态、Turnstile | `src/components/common/*` | ✅ |
| 1.7 | 通用组件：站点密码 / 管理员密码弹窗、地址凭证弹窗（含二维码、SMTP/IMAP、AI Agent）、公告 | `src/components/common/*` | ✅ |
| 1.8 | 布局：AppShell（inset 侧边栏 + 内容区）、主题切换、语言切换、模块切换 | `src/components/layout/*` | ✅ |
| 1.9 | 邮件组件：列表、阅读器（Shadow DOM 隔离）、附件、AI 提取信息、三栏工作区、发件箱工作区 | `src/components/mail/*` | ✅ |
| 1.10 | 写信组件：文本 / HTML / 富文本（Tiptap）、预览 | `src/components/compose/*` | ✅ |
| 1.11 | 路由骨架 + 各模块占位页、App 入口（Provider、启动加载设置）、分页 hook | `src/App.tsx`, `src/router.tsx`, `src/hooks/*` | ✅ |
| 1.12 | 类型检查 + 构建通过（tsc 0 错误；lint 仅警告） | — | ✅ |

## 阶段 2：邮箱主页（主线程负责）

| # | 任务 | 对应旧页面 | 状态 |
|---|------|-----------|------|
| 2.1 | 登录 / 创建地址（凭证登录、地址密码登录、域名/子域名/过期时间、随机名）+ 落地页 | `common/Login.vue` | ✅ |
| 2.2 | 地址切换器（本地缓存地址 + 用户绑定地址）、本地地址管理 | `AddressSelect.vue`, `LocalAddress.vue` | ✅ |
| 2.3 | 收件箱三栏（搜索、自动刷新、已读/未读、多选删除/下载、`?mail_id=`） | `MailBox.vue` | ✅ |
| 2.4 | 发件箱 | `SendBox.vue` | ✅ |
| 2.5 | 写信 / 回复 / 转发、申请发信权限 | `index/SendMail.vue` | ✅ |
| 2.6 | 地址设置（凭证、修改密码、清空收件箱/发件箱、删除地址） | `index/AccountSettings.vue` | ✅ |
| 2.7 | 自动回复 | `index/AutoReply.vue` | ✅ |
| 2.8 | S3 附件管理 | `index/Attachment.vue` | ✅ |
| 2.9 | 外观偏好设置、关于页 | `common/Appearance.vue`, `About.vue` | ✅ |

## 阶段 3：用户中心（子代理 A）

| # | 任务 | 对应旧页面 | 状态 |
|---|------|-----------|------|
| 3.1 | 登录 / 注册 / 邮箱验证码 / 找回密码 | `user/UserLogin.vue` | ✅ |
| 3.2 | Passkey 登录与管理、OAuth2 登录与回调 | `UserLogin.vue`, `UserOauth2Callback.vue`, `UserSettings.vue` | ✅ |
| 3.3 | 地址管理（绑定、解绑、转移、新建、切换） | `user/AddressManagement.vue`, `BindAddress.vue` | ✅ |
| 3.4 | 用户收件箱 / 发件箱 / 写信 | `UserMailBox.vue`, `UserSendBox.vue`, `user/SendMail.vue` | ✅ |
| 3.5 | 用户设置（账户信息、退出、Passkey 列表） | `user/UserSettings.vue` | ✅ |

## 阶段 4：管理后台 · 账号与邮件（子代理 B）

| # | 任务 | 对应旧页面 | 状态 |
|---|------|-----------|------|
| 4.1 | 地址账号列表（搜索、查看凭证、重置密码、清空、删除、批量操作） | `admin/Account.vue` | ✅ |
| 4.2 | 创建地址、批量创建、批量导出 | `CreateAccount.vue`, `BatchCreate.vue`, `BatchExportModal.vue` | ✅ |
| 4.3 | 全部邮件 / 未知收件人邮件 / 发件箱 | `Mails.vue`, `MailsUnknow.vue`, `admin/SendBox.vue` | ✅ |
| 4.4 | 管理员发信 | `admin/SendMail.vue` | ✅ |
| 4.5 | 发信权限管理 | `SenderAccess.vue` | ✅ |
| 4.6 | 统计概览 + 趋势图 | `Statistics.vue`, `StatisticsTrend.vue` | ✅ |
| 4.7 | 用户管理、用户地址管理 | `UserManagement.vue`, `UserAddressManagement.vue` | ✅ |

## 阶段 5：管理后台 · 设置类 + 其它（子代理 C1：5.1/5.2/5.4 中 AI 提取与 IP 黑名单/5.5；子代理 C2：5.3/5.4 中 Telegram/5.6/5.7）

| # | 任务 | 对应旧页面 | 状态 |
|---|------|-----------|------|
| 5.1 | 账号设置（黑名单、关键字等） | `admin/AccountSettings.vue` | ✅ |
| 5.2 | 用户设置、OAuth2 设置、角色地址配置 | `UserSettings.vue`, `UserOauth2Settings.vue`, `RoleAddressConfig.vue` | ✅ |
| 5.3 | Webhook 共享组件 + 地址 Webhook + 全局 Webhook + 邮件 Webhook | `WebhookComponent.vue`, `index/Webhook.vue`, `admin/Webhook.vue`, `MailWebhook.vue` | ✅ |
| 5.4 | Telegram 设置、AI 提取设置、IP 黑名单 | `Telegram.vue`, `AiExtractSettings.vue`, `IpBlacklistSettings.vue` | ✅ |
| 5.5 | Worker 配置、维护（清理）、数据库管理 | `WorkerConfig.vue`, `Maintenance.vue`, `DatabaseManager.vue` | ✅ |
| 5.6 | 兑换码管理 + 兑换页 | `RedeemCodes.vue`, `Redeem.vue` | ✅ |
| 5.7 | Telegram 小程序（地址管理、邮件查看） | `TelegramAddress.vue`, `telegram/Mail.vue` | ✅ |

## 阶段 6：集成与验收（主线程负责）

| # | 任务 | 状态 |
|---|------|------|
| 6.1 | 合并各模块、统一导航与路由、类型检查 + 构建 | ✅ |
| 6.2 | 本地起 Worker 联调，浏览器逐页冒烟测试（亮/暗色、桌面/移动端） | ✅ |
| 6.3 | 代码审查（正确性、与旧接口契约一致性） | ✅ |
| 6.4 | README：开发、构建、部署（Cloudflare Pages / 与 Worker 同域）说明 | ✅ |

---

## 进度日志

- 2026-11-19：确定技术栈与范围；完成阶段 0、阶段 1（基础层全部）、阶段 2.1–2.2。按用户要求暂停，推送到 GitHub。

- 2026-11-20：继续开发。新增 `docs/CONVENTIONS.md`（共享开发约定）、Telegram Mini App 脚本加载；派出 4 个子代理并行开发阶段 3–5；主线程开始阶段 2.3–2.9。
- 2026-11-20：阶段 2.3–2.9 完成，并与本地 Worker（e2e Docker）联调通过：建地址、凭证弹窗、三栏收件箱、远程图片拦截、写信（纯文本/HTML/富文本）、设置、偏好、自动回复、暗色、移动端单栏。修复：富文本编辑器在 StrictMode 下崩溃（改为 `key` 重挂载）；用自写 `lib/theme.ts` 替换 next-themes（React 19 下报 script 警告，`index.html` 内联脚本防闪烁）；写信页顶栏标题缺失；顶栏分隔线未居中；新增路由级错误页 `RouteError`。主包拆分后 200KB（gzip 69KB）。

- 2026-11-20：发现路由冲突——Pages 中间件 / Worker 会把 `/admin/*` 全部转发给后端 API，后台深链刷新会打到接口。后台前端路由改为 `/console/*`（`/admin` 重定向过去，`adminPath()` 构造链接），dev 代理改为与中间件一致的带斜杠前缀正则；已通知各子代理。新增 `pages/`（Pages 项目 + API 转发中间件），README 补全构建、配置、三种部署方式与兼容说明（6.4 ✅）。

- 2026-11-20：阶段 4 完成（子代理 B，已在本地 Worker 实测）：统计概览 + 趋势图、地址列表（服务端排序、批量操作带进度）、单个/批量创建 + CSV 导出、发信权限、全部/未知收件人邮件、发件箱、管理员发信、用户管理（含新增的给用户绑定地址）。主线程跟进：管理员发信改用独立草稿 `useAdminCompose`（`ComposeForm store`），发信成功提示合并为一条（`ComposeForm sentHint`）。

- 2026-11-20：阶段 3 完成（子代理 A，已在本地 Worker 实测桌面 + 390px）：登录/注册/验证码/找回密码、Passkey、OAuth2 登录与回调（沿用旧 state 键名）、地址管理（服务端搜索、转移、解绑、新建、绑定）、用户收件箱/发件箱（新增回复/转发）、写信、用户设置（Passkey 列表）。主线程跟进共享代码：侧栏「新建邮箱」漏绑定用户的 bug（`CreateAddressForm` 新增 `afterCreated` / `showCredential`，默认流程统一为切换→绑定→凭证弹窗）；`AddressLoginForm onSuccess({ bound })`；凭证弹窗取消自动聚焦（首次 Esc 被 tooltip 吃掉）。

- 2026-11-20：阶段 5 完成。子代理 C1（设置类，9 页）：邮箱设置、用户设置、OAuth2（4 种模板）、角色地址配置、AI 提取、IP 黑名单、数据库、Worker 配置、维护；共享 `use-settings-draft`（未保存改动离开确认）、`StringListInput`、吸底保存栏。子代理 C2：Webhook 过滤规则编辑器（可视化 + JSON，旧 34 条单测通过）、地址/全局/邮件 Webhook、Telegram 设置、兑换码管理 + 兑换页、Telegram 小程序面板与邮件页。主线程跟进：`confirm({ destructive })` 按钮未变红；Telegram 内侧栏「新建或登录邮箱」改用 `TelegramAddressPanel`；后台长导航自动滚动到当前项；`vite.config` 改用 `import.meta.dirname`。
- 2026-11-20：阶段 6.1/6.2 完成：tsc 0 错误、构建无警告、lint 0 错误（24 条警告）。全量页面冒烟（后台 22 页 + 用户中心 5 页 + 兑换页，浅色桌面 / 暗色桌面 / 浅色手机）0 控制台错误、0 接口失败、0 崩溃。已知后端旧问题（未改）：`/admin/account_settings` 仅在 `fromBlockList` 非空时写 KV，清空后保存不生效。

- 2026-11-20：补回旧版隐藏入口：连点站点 logo 5 次进入管理后台（`Logo` 组件内置，提示剩余次数，3 秒未点则重新计数；侧栏里点 logo 不再展开模块菜单，折叠为图标时除外；后台内不触发），落地页与侧栏均已在浏览器实测。站点/管理员密码框的 Turnstile 改为仅在 `enableGlobalTurnstileCheck` 时显示（与旧版一致）。

- 2026-11-20：6.3 代码审查完成（3 个审查代理对照 Worker 源码，接口契约全部一致），修复 14 处：
  - 邮箱/共享层：分页 hook 无数据时 `items` 每次新建导致无限渲染；`hasContent` 用 `innerHTML` 解析转发正文可触发 XSS（改 `DOMParser`）；切换邮箱期间仍显示上一个邮箱的邮件（`addressSettings.jwt` 不一致时卸载页面，分页占位数据不跨列表）；`loadAddressSettings` 迟到响应覆盖当前地址；登录表单未走 `switchAddress`；access token 刷新重试前校验会话未变；附件 blob URL 复用并按 LRU 释放、.eml 按需生成。
  - 用户侧：兑换码列表加载失败无提示；兑换码导出 CSV 补 BOM；关闭发信时 `/sent`、`/compose`（邮箱与用户中心）重定向。
  - 后台：发信权限、修改角色弹窗取消后重开仍是旧草稿；有未保存改动时退出管理员不生效；邮箱设置保存后刷新期间可重复提交；接收屏蔽关键词清空无效（后端限制）加提示。
  - 定向浏览器测试：XSS 不执行、切换邮箱不再闪现旧邮件、列表接口 500 时无渲染循环。
- 2026-11-20：按用户要求：侧栏菜单分组可折叠（点分组标题，按模块记住状态，当前页所在分组自动展开，图标模式下忽略）；侧栏宽/窄模式（底部「收起菜单」按钮 + ⌘B/Ctrl+B，状态持久化；桌面端顶栏开关移除，仅手机端保留）。

- 2026-11-20：写信正文输入框（纯文本 / HTML / 富文本）去掉聚焦光圈。
- 2026-11-20：支持 Cloudflare 控制台「Continue with GitHub」部署（Workers 静态资源）：新增 `wrangler.jsonc`（`dist` + SPA 回退）、`.node-version`、`packageManager`、`deploy` 脚本；干净目录模拟 CI 安装/构建、`wrangler deploy --dry-run`、`wrangler dev` 深链刷新均通过。README 补部署方式 C。
- 2026-11-20：线上 Worker 为 v1.13.0（趋势统计接口 v1.14.0 才有），统计页兼容旧版返回（只显示总数并提示升级）；对比 v1.13.0 与 main 的路由完全一致，其余新字段在旧版缺失时均按关闭处理，仅转发规则的收件人正则 / 删除原邮件选项在旧版不生效。邮件列表栏改为像素宽度（默认 360px、最小 280px，窗口变宽只加宽阅读区，拖动宽度持久化；`tm-prefs` 升到 v1 并丢弃旧的百分比值）。
- 2026-11-20：全站输入框去掉聚焦光圈和边框变色（`Input`、`Textarea`、`InputGroup`、后台标签输入框；按钮、开关、下拉等仍保留键盘聚焦提示）；OAuth2 类型卡片的图标、名称、单选框垂直居中。
- 2026-11-20：新增 `docs/UPSTREAM.md`，记录改造基线（上游 `a40a6b0`）与同步方法；线上后端已升级到 v1.15.0。同步上游 `665614b`、`50619c4`：创建邮箱的过期预设改为提交绝对时间 `expiresAt`（新版后端不再接受 `expiresIn`，基线版本也兼容），本地 Worker 实测到期时间正确。
- 2026-11-20：邮件页（收件箱、用户中心、后台所有邮件 / 无收件人邮件）默认不再自动打开第一封，阅读区显示「选择一封邮件」；`?mail_id=` 链接仍自动打开那封邮件（手机端返回后不再重新打开）。
- 2026-11-20：统计页日期选择弹层去掉 UTC 标签（页面说明里已注明按 UTC 日期统计）。
- 2026-11-20：部署改为只在推送 `v*` tag 时触发：新增 GitHub Actions `.github/workflows/deploy.yml`（构建 + `wrangler deploy --tag`，也可在 Actions 页手动运行；缺少配置时直接报错）。需在 Cloudflare 断开 Worker 的 Git 自动构建，并在 GitHub 仓库配置 `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`（secrets）和 `VITE_API_BASE`（variable）。README 部署方式 C 已更新。
- 2026-11-20：新增 `docs/DEPLOYMENT.md`（中英双语），详细说明 GitHub Actions 打标签发布、Cloudflare 关联仓库构建两种部署方式，以及部署后检查（`FRONTEND_URL`、Turnstile 域名、OAuth2 回调、Telegram 小程序）、从旧前端迁移、常见问题；README 改为中英双语并精简，部署部分指向该文档。
- 2026-11-20：新增 `.github/workflows/sync.yaml`（参考上游的 Upstream Sync）：只在 fork 中运行，每周一 00:00 UTC 或手动从 `berry-shake/temp-email-web` 同步 `main`；同步不复制标签、不触发部署。同步内容包含 workflow 改动时需在 fork 配置 `UPSTREAM_SYNC_TOKEN`（`repo` + `workflow` 权限）。说明见 `docs/DEPLOYMENT.md`「从 fork 部署」。
- 2026-11-20：README 和部署文档改为中英分开两份（`README.md` / `README.en.md`，`docs/DEPLOYMENT.md` / `docs/DEPLOYMENT.en.md`，中文为主、顶部互链），并精简内容：路由与兼容说明并入部署文档「从旧前端迁移」，其他托管方式折叠显示，常见问题改为问答。
- 2026-11-20：部署触发对齐上游：`deploy.yml` 增加 `workflow_run`（fork 中 Upstream Sync 成功后自动部署；源仓库和同步失败时跳过），保留 `v*` 标签和手动运行，推送 `main` 仍不部署。README 加「Deploy to Cloudflare」按钮（同上游，链接到部署文档；Cloudflare 真正的一键部署不支持构建变量 `VITE_API_BASE`，且复制出的仓库不是 fork、无法同步，故未采用）。
- 2026-11-20：回滚 Cloudflare Pages 同源部署（`a5f29cd` 撤销 `badab81`），恢复 Worker 静态资源部署，构建时需要 `VITE_API_BASE`（已在 fork 的 Actions Variables 配置）。
- 2026-11-20：移动端优化（360px 全量页面截图 + 溢出 / 点击区域 / 输入框字号检测）：
  - 阅读页：HTML 邮件被裁切——`<article>` 的 grid 列被 600px 宽的邮件表格撑开，标题和正文一起超出屏幕。grid 改为 `grid-cols-[minmax(0,1fr)]`（收件箱与发件箱阅读区），正文容器可横向滚动；手机上正文去掉卡片边框、铺满屏幕宽度（`READER_MAIL_FRAME`）。
  - 写信页：发件人 / 收件人名称在手机上换到单独一行（原来发件地址被挤成「t…」，后台发信的发件邮箱输入框只剩约 20px）；发件地址手机上换行显示完整，发信额度只显示数字。
  - 小屏幕上所有输入框统一 16px（`index.css`），避免 iOS Safari 聚焦时放大页面。
  - 手机上收件箱列表上方显示当前邮箱地址和复制按钮；顶栏、阅读页工具栏、列表工具栏按钮放大到 36px；落地页顶部「用户中心」「管理后台」只显示图标（优化清单第 1 项）。
  - 管理后台隐藏入口：连点 logo 的提示改到屏幕底部（原来在手机上横跨顶部、盖住 logo，每两次点击只有一次算数）；logo 关闭双击缩放、点击区域扩大到 44px，并新增长按 0.7 秒直接进入。

- 2026-11-20：iPhone 真机测试（iPhone 镜像 + 局域网开发服务器）后继续优化移动端：
  - 新设备上的管理员入口：落地页与侧栏底部版权旁加「管理员登录」链接（已有「管理后台」按钮时、Telegram 小程序和后台内不显示）；logo 手势保留，logo 旁的站名禁止选中（连点会选中文字）。
  - 后台表格（地址列表、用户管理、发信权限、用户地址弹窗）：手机上最后一列操作固定在右侧（`table-sticky-end`）。
  - 阅读页：WebKit 不对表格应用 `max-width`，600px 的营销邮件在 iPhone 上仍要横向滑动；改为邮件比阅读区宽时整体按比例缩小（`zoom`，与系统邮件 App 一致），阅读区变宽或图片加载后重新计算。
  - `<html lang>` 在首屏前按用户语言设置（原来固定为 `en`，iOS Safari 对中文页面弹出「从英语翻译」）。
  - 手机上底部提示让开 iOS Safari 浮动工具栏（`mobileOffset.bottom = 100lvh - 100dvh + 16px`）。

- 2026-11-20：线上真机测试（`mail-next.lemonzuo.org`，只读操作）通过。修复：邮件列表摘要里营销邮件预览头的不可见填充字符（零宽字符、U+034F、软连字符等）不再显示成一大段空白，组合 emoji 用的 ZWJ 保留。
- 2026-11-21：只有 HTML 正文的邮件，列表摘要在段落、标题、表格单元格、换行等块级边界补空格，不再出现「Sign in to ClaudeClick the button」这种相邻段落粘连；行内标签（`<b>`、`<a>`）不受影响。
- 2026-11-21：邮件列表里识别出的验证码 / 链接改成可直接复制的按钮，复制结果在按钮上显示（绿勾 / 红叉，1.5 秒后恢复），不弹提示；点按钮或在按钮上按回车 / 空格都不会打开邮件。后端已开启 Workers AI 识别（`AI_EXTRACT_MODE = "ai"`）。
- 2026-11-21：发件箱在桌面端也不再自动打开第一封邮件，和收件箱一致：选中前阅读区显示「选择一封已发送邮件」。
- 2026-11-21：桌面端设置类页面（`Page` 非 `wide`）和写邮件表单的最大宽度从 896px 放宽到 1280px（`max-w-7xl`）：1440 宽基本铺满，1920 宽左右留白从约 400px 降到约 210px。「创建地址」是短表单，单独收窄到 768px，创建方式切换条改为按内容宽度。
- 2026-11-21：全站交互巡检（桌面 + 手机，逐个点击所有按钮 / 菜单 / 弹窗，加邮箱、用户中心、管理后台核心流程）后的调整：S3 未启用时附件页直接说明、不再请求（原来 500 后显示「没有附件」）；危险操作确认按钮写明动作（原 10 处为「确认」）；清空草稿可撤销；保存 / 删除 / 清空的成功提示统一为「已保存 / 已删除 / 已清空」；后台发信、Webhook 示例模板、添加邮箱弹窗的文案；Telegram 查看状态失败时提示检查 Bot Token。

- 2026-11-23：管理员入口按设备区分，每种宽度只有一个：手机（< 768px）只显示页脚「管理员登录」链接，Logo 不再响应连点 / 长按；平板和电脑只保留 Logo 连点 5 次 / 长按，页脚链接隐藏。站点 / 管理员密码弹窗保持原生 `type=password`，加 1Password / LastPass / Bitwarden 的忽略标记（`PasswordInput noAutofill`）；`autocomplete="one-time-code"` 实测 Chrome 仍列出已保存账号，改试 `autocomplete="new-password"`（Chrome 无视密码框上的 `autocomplete="off"`）。同日试过的 `-webkit-text-security` 文本框方案已撤回。
- 2026-11-29：所有邮件列表（收件箱、发件箱、用户中心的邮件 / 已发送、后台的邮件 / 发件箱 / 未知邮件）从翻页改为滚动加载（`useInfiniteList`）。
  - 加载：每次 20 封，滚到底之前自动取下一批。底栏显示「已加载 n / 总数 封」，到底显示「没有更多邮件了」，加载失败时给重试按钮。
  - 后端只支持按位置分页（offset）：后来的新邮件会让下一批里出现重复，按 id 去掉；本地删掉的邮件会从下一批的 offset 里减掉，不会漏邮件。
  - 自动刷新只取最新一批：列表在顶部时，新邮件直接插到最上面；已经往下滑了，就显示「n 封新邮件」提示条，点击后回到顶部。原来会把人踢回第 1 页。
  - 刷新按钮：只保留最新一批，并回到顶部。
  - 阅读页「下一封」：停在已加载的最后一封时，会先加载下一批再打开。
  - 搜索、全选：作用于已加载的邮件。搜索时不自动加载，改成「加载更多邮件继续搜索」按钮。
  - 手机上打开邮件再返回，保持原来的滚动位置。
  - 已读状态直接写进缓存，加载更多不会再把已读的邮件变回未读。
- 2026-11-30：移动端评估（360 / 390 全量页面、iPhone WebKit、平板 768 / 820 / 1024，加返回键、切回前台等交互）后的修复：
  - 平板竖屏阅读区只有约 200px（侧栏 256 + 列表 300 固定）：邮件页按实际可用宽度决定分栏（`usePaneMode`，小于 720px 时列表和阅读区轮流显示，和手机一样有返回按钮），不再只看是不是手机。1024 横屏仍是左右分栏。
  - 系统返回（Android 返回键、iOS 边缘右滑）：列表和阅读区轮流显示时，打开的邮件是一条浏览记录（`useHistorySelection`），返回关闭阅读页而不是离开收件箱；上一封 / 下一封替换这条记录，一次返回仍回到列表。手机侧栏抽屉同理（`MobileSheetHistory`）：返回关闭抽屉；点外面关闭或从抽屉跳到别的页面后，不会留下多按一次的返回。
  - 切回页面立即查新邮件：从别的标签页 / App 切回、解锁手机、iOS 从缓存恢复页面时马上取一次最新一批（不管有没有开自动刷新，5 秒内不重复）；页面在后台时自动刷新暂停、不发请求。
  - 邮箱地址换行（`AddressText`）：优先在 `@` 处断开，某一段比整行还长时才在段内断开；用在收件箱顶部地址、写信发件人、我的邮箱列表、账户与安全、邮箱切换菜单、阅读页发件人 / 收件人。原来这些地方要么截断看不到域名，要么从单词中间断开。
  - 手机上小按钮统一放大（`index.css`）：`sm` / `icon-sm` / `icon-xs` 尺寸的按钮、切换、下拉框最小 36px，`xs` 文字按钮最小 32px，默认样式的标签栏 40px；按 `data-size` 匹配（提示框 / 菜单包裹会替换 `data-slot`），输入框内的按钮和链接样式按钮不变。勾选框和开关本身已有扩大的点击区域，不用改。后台剩余的小目标（搜索框内「查询」、表头排序、标签输入框）未改。
- 2026-12-05：同步上游到 `ddf4572`（记录见 `docs/UPSTREAM.md`）：
  - AI 摘要 / 翻译（上游 #1255 / #1266 / #1269）：后端开了 `ENABLE_MAIL_PROCESSING` 并且地址在 AI 白名单内时，收件箱阅读页显示「摘要」「翻译」。摘要显示在正文上方，可关闭；翻译替换主题和正文，再点「显示原文」切回，切换纯文本 / HTML 视图时译文作废。翻译语言在偏好设置里选（默认跟随界面语言）。后端设置为由服务端读取邮件时，只发送格式和语言，译文里的内嵌图片换回本地附件地址。
  - 正文格式：只有一种正文的邮件始终显示那一种，「查看纯文本 / 查看 HTML」只在两种都有时出现。原来只有 HTML 的邮件在「默认以纯文本显示」时会显示整封原始邮件。
  - 过期标记改为「已过期（待删除）」，页面开着时到期也会自动变（每 10 秒，`useNow`）；我的邮箱在手机上（过期时间列隐藏）把标记显示在地址下面。
- 2026-12-10：同步上游到 `c1ad9b2`（记录见 `docs/UPSTREAM.md`）：
  - 收件箱默认不统计邮件总数（上游 #1294）：请求带 `pagination=simple`，后端只返回「还有没有更多」，不再每次打开和刷新都数一遍全部邮件；列表底部显示「已加载 n 封」，全部加载完才显示「n / n 封」。偏好设置 →「显示收件箱邮件总数」打开后恢复原来的计数。管理后台和用户中心的列表照旧计数。
  - 从右往左书写的邮件（上游 #1289）：净化后保留邮件在 `<html>` / `<body>` 上声明的方向，阅读区按它显示。
  - 首页登录卡片：去掉「帮助」标签，「登录邮箱」放在前面并默认选中；站点不开放创建时只显示登录表单，副标题改为说明不能创建；管理员联系方式移到卡片下方。
- 2026-12-16：同步上游到 `4b15104`（记录见 `docs/UPSTREAM.md`）：
  - 管理后台「创建地址」（上游 #1303）：「启用前缀」开关一直显示，打开后可以填自定义前缀（留空用站点前缀）；单个创建可选「手动填写 / 随机生成」；随机地址只用小写字母，位数可设（1–30，默认 5），同一批内不重复，1 位字母时同一域名最多 26 个；批量默认数量改为 5。去掉了原来的「生成随机名字」（假名字）。
  - Webhook 的 Bark 预设改为 POST `https://api.day.app/push`，`device_key` 放在请求体里，带邮件链接（上游 #1299）。
- 2026-12-22：同步上游到 `74c21cc`（记录见 `docs/UPSTREAM.md`）：AI 翻译语言加「Tiếng Việt」（后端已支持 `vi`）；创建邮箱在人机验证（Turnstile）拿到令牌前按钮保持禁用（上游 #1321）；密码登录时只填空格的邮箱地址在前端拦下。
- 2026-12-24：同步上游到 `ccf4c8cf`（记录见 `docs/UPSTREAM.md`）：
  - 新邮件通知（上游 #1300 / #1328）：「账户与安全」里多一个开关，后端配置了 Web Push 才显示。开启后，关掉网页也能收到通知；同一个邮箱只通知最后开启的那台设备；退出、从本地移除邮箱时自动取消。iPhone / iPad 要先添加到主屏幕（为此加了 `manifest.webmanifest` 和 PNG 图标）。点通知打开对应邮件，邮件属于这个浏览器里的另一个邮箱时自动切过去。
  - 用户设置加「备用验证码发件人」（上游 #1322 / #1325）：主发件地址发送失败时按顺序改用。

## 下次继续（交接说明）

1. 阶段 0–6 全部完成。后续优化统一记在 [docs/IMPROVEMENTS.md](./docs/IMPROVEMENTS.md)（含原先列在这里的 lint 警告、旧版偏好设置迁移、密码弹框实测），按其中的优先级推进。
2. 本地联调环境：`cloudflare_temp_email/e2e` 下 `docker compose -p tmweb up -d --build worker mailpit`，再 `POST /admin/db_initialize`、`/admin/db_migration`；前端 `DEV_PROXY_TARGET=http://localhost:8787 pnpm dev`。冒烟脚本在仓库外（`/tmp/tm-smoke`），后台免密（e2e 配置 `DISABLE_ADMIN_PASSWORD_CHECK=true`）。
3. 规则：前端路由不能以后端前缀开头（后台在 `/console/*`，见 `docs/CONVENTIONS.md`）。

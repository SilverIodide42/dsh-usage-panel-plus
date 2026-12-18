# dsh-usage-panel-plus — 项目交接文档（HANDOFF）

> 最后更新：2026-12-18 · 当前版本 **0.3.1** · 交接时状态：已发布并安装（tag `v0.3.1` / Release id 487961516 / 市场 PR #24388 已就地更新至 0.3.1，CI `check` 排队；npm 未发布）
>
> 新对话开始时，把本文件路径告诉助手即可：`tools/usage-panel-publish/HANDOFF.md`（相对工作区根）。

## 1. 一句话说清这是什么

DSH（DeepSeek Harness）的**独立用量统计面板插件**，改自 HaoyueQin 的 `dsh-usage-statistics-panel`（MIT），包名 `dsh-usage-panel-plus`，与上游并存不冲突。
它读取 DSH 会话日志，按日/小时/模型/供应商/会话统计 Token、请求、轮次、缓存命中率，并提供趋势图、热力图、环形图、CSV 导出和输入区底部统计条增强。

## 2. 关键位置

| 用途 | 路径 |
|---|---|
| **源码仓库（工作树）** | `D:\System\文档\deepseek-harness\default-workspace\tools\usage-panel-publish\`（git，分支 `main`） |
| 本机已装包 | `C:\Users\ZYY\.dsh\profiles\desktop\node_modules\dsh-usage-panel-plus\`（`file:` 依赖） |
| 数据存储（4 表） | `C:\Users\ZYY\.dsh\storages\usage_panel_plus.json`（`days` / `hours` / `sessions` / `session_meta` + `global` 游标） |
| 旧库（只读历史） | `C:\Users\ZYY\.dsh\storages\usage_history.json`（2026-11-09 停更，已一次性导入） |
| 会话原始日志 | `C:\Users\ZYY\.dsh\sessions\<workspace-key>\<session-id>\session.v4.jsonl.zstd`（多帧 zstd） |
| 独立对账/验证工具 | `tools\usage-panel-verify\`（oracle.mjs / compare.mjs / verify-design.mjs / shot-panel.mjs / run-all.mjs 等） |
| 实时 API 探针 | `tools\verify-live.mjs` |
| 宿主重启脚本 | `tools\restart-host.ps1` |
| 市场 PR 脚本 | `tools\update-awesome-020.mjs`（当前版本用；0.1.3 的是 `update-awesome-013.mjs`） |
| Release 辅助 | `tools\gh-release-panel.mjs` |
| npm 发布脚本 | `tools\publish-npm.ps1`（`-Check` 检查登录状态；需要用户本人 `npm login`） |
| 实机截图与验证报告 | `reports\usage-ui-shots\`（`v02-light.png` / `v02-dark.png` / `v02-narrow.png` / `verify-design.json`） |
| 历史语义审计报告 | `reports\usage-semantics-20261113\`、`reports\usage-status-20261119\` |
| 工作区记忆 | `AGENTS.md`「近期状态」2026-12-17 条目（含更详细的坑与数字） |

## 3. 当前发布状态（交接时）

- **0.3.1（已发布并部署）**：
  - **顶栏卡片统一**：`.topBar` 去掉 `radial-gradient` 与 `--dsw-shadow-lv2`，边框改回 `var(--usage-hairline)`，与 `.toolbar`、`.section`、`.card` 共用同一套表面 recipe（hairline + `--usage-radius-frame` + `--usage-fill-frame`，无阴影）；品牌磁贴仍保留柔和强调色作为唯一识别点。
  - **自定义范围不挤压布局**：日期输入不再进入 toolbar 的 flex 行，改为 `.rangeDock` 内绝对定位的 `.customPopover`（`top: calc(100% + 10px)`，toolbar 设 `position: relative`）；`customIncomplete` 提示移入浮层；≤460px 时 `.rangeDock` 变 static 让浮层锚定到整个 toolbar 下方，避开换行后的 actions 行并保持在视口内。
  - **验证**：`tsc --noEmit` 0；**459 tests / 39 files**（新增 page-chrome 统一表面/浮层守卫 + panel 自定义浮层 DOM 断言）；实机 `verify-design.mjs` **30/30**：顶栏与工具栏 bg/border/radius 完全一致，1440 选择自定义前后 toolbar 高 58px、actions (x929,y130) 与首行卡片 y193 不变，浮层 x393..775 / y172..255 且无横向溢出；390 选择自定义前后 toolbar 高 166px、actions y248、首卡 y345 不变，浮层 x37..355 / y334..457（actions bottom 314）无溢出。截图 `reports/usage-ui-shots/v02-light.png`、`v02-dark.png`、`v03-light-custom.png`、`v03-narrow-custom.png`、`verify-design.json`。
  - **tag / Release**：`v0.3.1` 已推（annotated tag `366da51` → commit `36af324`）；CI run `50308248952` 成功 → Release id `487961516`，名称 `dsh-usage-panel-plus 0.3.1`，正文已 PATCH；资产 `dsh-usage-panel-plus-0.3.1.tgz` **1,212,973 B / sha256 `dc4701d640d9a660df6704d27c76cc96ee5bb065097ce09b0e7aad8f29a9afca`**。已下载核对 digest 一致；解包后 `lib/index.js`、`lib/client.js`、`lib/client-registry.js`、`dsh.plugin.json` 与本地构建逐字节相同（`package.json` 仅差 pnpm pack 去掉的 `prepublishOnly`）。
  - **市场（awesome-dsh-plugin）**：PR [#24388](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/24388) 仍 open / mergeable，已就地改为 0.3.1（分支 `update-usage-panel-plus-0.3.0` head `fe50486`）：`tarball:` 指向 `releases/download/v0.3.1/dsh-usage-panel-plus-0.3.1.tgz`，`description.en/zh` 的路由准入提示保持移除（diff +3−3；合并前市场条目仍指 v0.2.1）。
- **0.3.0（已发布并部署）**：
  - **顶栏 + 工具栏重设计**：独立页 `.backRow` 内新增 `.topBar` 卡片——左侧返回按钮 + 竖分隔线 + 36px 强调色品牌图标磁贴 + 18px 标题 + 12px 副标题（`pageSubtitle`），右侧为「仅本机数据」胶囊（`localOnly`，带 6px 强调色圆点）；≤640px 隐藏胶囊，≤480px 收窄内边距并隐藏分隔线。`.toolbar` 改为独立带边框的 control bar 卡片。`--usage-*` 尺度定义移到 `.page, .panel` 共享（此前只在 `.panel` 上，页头在 `.panel` 外，导致 `var(--usage-*)` 解析为空、topBar 背景/圆角失效）。Plugins 页内嵌入口不加重复 chrome；新增 en/zh/zh-TW 文案。
  - **DSH 宿主路由准入**：`UsageWebRoute` 增加必填 `auth: 'required'`；`buildUsageRoute` 返回 `{ kind: 'prefix', path: '/usage-panel-plus/api', auth: 'required', handler }`。`package.json` 增加 `engines.dsh: ">=0.2.3"`（`dsh.plugin.json` 同步；peer 依赖保持 optional 仅作类型参考）。DSH 0.2.3+ 的 WebServer 先做路由准入，只有带 live 认证 Peer 的请求才进入 handler；插件自带 Host/Origin 信任围栏保留为第二层。实测无 cookie 的 GET/POST `/usage-panel-plus/api/status` → `401 unauthorized`（`Cache-Control: no-store`）；带 DSH cookie 的 `verify-live` 通过。旧宿主（<0.2.3）用户应留在 0.2.1。
  - **验证**：`tsc --noEmit` 0；**457 tests / 39 files**（新增 3 个测试用例：routes 显式 auth、manifest engines floor、独立页 header DOM；另在既有测试补 topBar/toolbar 样式守卫）；实机 `verify-design.mjs` **27/27**（新增顶栏卡片、36px 品牌磁贴、副标题、作用域胶囊、工具栏卡片、390px 隐藏胶囊且不溢出）；`verify-live.mjs` 通过。本机 profile 已同步 0.3.0 且与仓库逐字节一致；宿主半变更已用 `tools/restart-host.ps1` 重启加载（重启后当时 `DSH_WEB_URL` = http://127.0.0.1:5235，端口随重启漂移，以运行时为准）。截图证据在 `reports/usage-ui-shots/`。
  - **tag / Release**：`v0.3.0` 已推（annotated tag `e5b4e64` → commit `325e4c2`）；CI run `50289307771` 成功 → Release id `487818753`，名称 `dsh-usage-panel-plus 0.3.0`，正文已 PATCH 为 0.3.0 说明；资产 `dsh-usage-panel-plus-0.3.0.tgz` **1,212,670 B / sha256 `0cb899411b7d98690664984779d7e151b88e69c31d6667ff88ea94e2df6ef344`**。已下载核对 digest 一致；解包后 `lib/index.js`、`lib/client.js`、`lib/client-registry.js`、`dsh.plugin.json` 与本地构建逐字节相同，`package.json` 仅差 pnpm pack 自动去掉的 `prepublishOnly`。
  - **市场（awesome-dsh-plugin）**：新 PR [#24388](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/24388)（open / mergeable，`check` 排队中；分支 `update-usage-panel-plus-0.3.0` head `c870606`）——把 `tarball:` 从 v0.2.1 指向 v0.3.0，并从 `description.en/zh` 移除维护者在 `664ad7aa77` 加的路由准入提示（diff +3−3）。
- **0.2.1（已发布并部署）**：修复时间范围选中态不可辨——active chip 由 `--dsw-alias-bg-layer-1`（亮色白 / 暗色 #232324）改为 DSH 原生柔和强调芯片配色：`--dsw-alias-state-business-tertiary` 底 + 强调色文字（`--dsw-alias-state-business-primary` 70% 混 `--dsw-alias-label-primary`），悬停时底色再混入 6% 强调色（与 DSH 自带 chip 同配方），避免实心黑白 pill 过于突兀；范围标签 `white-space: nowrap`，≤460px 时同一分段控件排成 4 × 2 网格（390px 下无换行、无横向溢出）。`lib/client.js`、`lib/client-registry.js` 已重建并同步到本机 profile（版本号同步 0.2.1），宿主半未改，无需重启，刷新页面即生效。
  - **tag**：`v0.2.1` 已推（指向 `9666ea8`，annotated tag `a69fc43`）；CI workflow `release` run `50069461543` 成功。
  - **GitHub Release**：id `486457670`，名称 `dsh-usage-panel-plus 0.2.1`，正文已 PATCH 为 0.2.1 修复说明；资产 `dsh-usage-panel-plus-0.2.1.tgz` **1,211,374 B / sha256 `ee28a8fe5b4a904d1901910d6e3f9469d3b8c7fdc6bc4677ecdbe79fc811765d`**。已下载核对 digest 一致，解包后 `lib/index.js`、`lib/client.js`、`lib/client-registry.js` 与本地构建逐字节相同（`package.json` 仅差 pnpm pack 自动去掉的 `prepublishOnly`）。
  - **市场（awesome-dsh-plugin）**：PR #24026 已于 2026-12-17T22:55:54Z 合入（merge commit `7ca80ee`），市场条目已指向 v0.2.1。随后维护者提交 `664ad7aa77` 在 `description.en/zh` 补充了「注册了未接入 DSH 路由准入的 HTTP 路由」提示；0.3.0 补齐准入后需提交更新移除该提示。
- **git**：`main` 含 v0.2.0 发布提交 `2fb92f7`、交接文档 `8b8a843`、0.2.1 修复 `cf7c300`、交接状态 `9666ea8`、0.2.1 发布状态 `c9e5389`、0.3.0 提交 `325e4c2`、0.3.0 发布状态 `869ef78`、0.3.1 修复 `36af324`（均已推送 origin/main；tag `v0.3.1` 指向 `36af324`）；发布状态文档提交随本次更新推送。
- **tag**：`v0.2.0` 已推。
- **GitHub Release**：`v0.2.0`，Release id `486404612`，由仓库自带 `.github/workflows/release.yml` 在推 tag 后自动创建并上传资产；之后已用 PATCH 更新正文。
  - 资产：`dsh-usage-panel-plus-0.2.0.tgz`，**1,210,764 B**，sha256 `3f81d8e5e02704a37c9a3455857099f35a4827917086229940da1f75b44032c5`
  - 已验证：解包后的 `lib/index.js`（88,707 B）与 `lib/client.js`（211,753 B）和本地构建**逐字节相同**。
- **市场（awesome-dsh-plugin）**：PR [#24026](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/24026)（open / mergeable），只把 `data/plugins/SilverIodide42__dsh-usage-panel-plus.yml` 的 `tarball:` 指向 v0.2.0；0.1.3 的 PR #16862 已合并。合并前市场条目仍指向 0.1.3。
- **本机 profile**：`package.json` / `dsh.plugin.json` / `lib/**` 已同步 0.3.1，与仓库逐字节一致；0.3.1 只改客户端半（`lib/client.js` / `lib/client-registry.js`），宿主半未变，无需重启，刷新页面即生效（端口以运行时 `DSH_WEB_URL` 为准）。
- **npm**：未发布。本机无 npm 登录凭据，且包名 `dsh-usage-panel-plus` 在 npm 未被占用；需要用户本人先 `npm login`（不要在对话里要 token），再跑 `tools\publish-npm.ps1`。

### 版本历史

| 版本 | 内容 |
|---|---|
| 0.1.1 | 独立身份、lib 入库、纯 MIT LICENSE + NOTICE 派生说明 |
| 0.1.2 | 修复 NaN 永久污染、标题调用缺 hour 键、`liveMarked` 泄漏、旧库导入坏行致命；旧库导入改为只写缺失 key（冲突保留目标行）；启动不再因 ready 标记跳过 unseen 回扫 |
| 0.1.3 | 启动后每 5 分钟补扫（`catchUpIntervalMs`，0 关闭）；跨进程静默门限（`quietMs` 默认 120 s，log mtime 判活）；状态接口加 `pendingSessions` / `recordFailures` |
| **0.2.0** | DSH 原生视觉（圆角/卡片底色/分段控件/图标磁贴/区块卡片/悬停列高亮/深色跟随 `body[data-ds-dark-theme]`/窄屏修复）；后端：每行写串行化（修并发新建行丢样本）、`readJsonBody` 多字节分块解码、compaction 令牌归一化 |
| **0.2.1** | 时间范围选中态改为 DSH 柔和强调芯片（business tertiary 底 + 强调色文字，悬停加深 6%；明/暗主题清晰且不突兀）；范围标签不换行，≤460px 改 4 × 2 网格，修复 390px 下「30 天」「自定义」逐字折行；新增样式守卫与实机校验（454 tests / 39 files，verify-design 22/22） |
| **0.3.0** | 顶栏重设计（品牌磁贴 + 副标题 + 仅本机数据胶囊 + 返回）与框架式工具栏卡片；`--usage-*` 尺度移到 `.page, .panel` 共享；路由显式 `auth: 'required'` + `engines.dsh: ">=0.2.3"` 接入 DSH 宿主准入（无凭据 401）；457 tests / 39 files，verify-design 27/27 |
| **0.3.1** | 顶栏 header 与 toolbar 统一为与卡片/区块相同的表面 recipe（hairline + frame radius + card fill，去阴影/渐变）；自定义日期浮层化（不再把右侧操作按钮与下方卡片挤下去，390px 浮层位于操作行下方且不出界）；459 tests / 39 files，verify-design 30/30 |

## 4. 开发环境与常用命令

- **自带 Node 24**：`C:\Users\ZYY\AppData\Local\Programs\DeepSeek Harness\resources\runtime\primary-runtime\dependencies\node\bin\node.exe`（v24.22.3）
- **自带 pnpm**：`...\runtime\primary-runtime\dependencies\pnpm\bin\pnpm.cjs`（v11.28.5）
- 运行 vitest / 构建前把 Node 24 的 `bin` 目录放到 `PATH` 最前（PATH 里的 node 是 v26，也行，但插件宿主用自带 Node 24；经验是统一用自带 Node）。
- 在本仓库根 `tools\usage-panel-publish\` 执行：

```powershell
$nodeDir='C:\Users\ZYY\AppData\Local\Programs\DeepSeek Harness\resources\runtime\primary-runtime\dependencies\node\bin'
$node="$nodeDir\node.exe"
$pnpm='C:\Users\ZYY\AppData\Local\Programs\DeepSeek Harness\resources\runtime\primary-runtime\dependencies\pnpm\bin\pnpm.cjs'
$env:PATH="$nodeDir;$env:PATH"
& $node $pnpm install --frozen-lockfile      # 仅在仓库 node_modules 缺失时；绝不在 profile 里跑 pnpm install
& $node $pnpm run typecheck                  # tsc --noEmit
& $node $pnpm exec vitest run                # 全量测试：459 tests / 39 files
& $node $pnpm run build                      # tsdown → lib/index.js、lib/client.js、lib/client-registry.js、lib/types/**
```

**注意**：`pnpm test` 脚本内部会再调 `pnpm`，在自带 Node 下有时找不到；分开跑 `vitest run` 与 `build` 最稳。`lib/` **必须提交**（`package.json` 没有 `prepare`，`.gitignore` 只忽略 `lib/**/*.map`）。

## 5. 源码结构

宿主半（ESM，改后需重启 DSH）：
- `src/index.ts`：`apply()` 装配、`sharedStore` 全局单例、`/reset` 重建、`ensureHourHistory` / `ensureSessionHistory`、5 分钟补扫 tick
- `src/collector.ts`：`UsageFold`（`(turn, step)` 去重、`compaction/summary`、`turn/end`、`step/start`/`llm/retry-started` 请求标记）、`UsageCollector`（live `session/event`、`session/disposed`、`llm/stream` title 调用、backfill/backfillHours/backfillSessions 共享 `scan()`、`refreshLogMtimes` / `logStillGrowing`）
- `src/store.ts`：`UsageStore`（4 张表 + `global` 游标；`record`/`recordHours`/`recordSession`/`recordSessionTitle`；`serializeRow` 按行串行；`importLegacyOnce` 只写缺失 key；`reset` / `resetSessionsForRebuild`；zod schema `usageDayRowSchema` 等）
- `src/routes.ts`：`POST /usage-panel-plus/api/{range,status,reset}`；`resolveRange`、`granularityOf`（today/3 按小时，其余按天）、`aggregateRange`（含 previous 对比窗口）
- `src/query.ts`：`aggregateSamples`（总量 = input+output+cacheRead+cacheWrite；缓存率 = cacheRead / (cacheRead+input+cacheWrite)）、`aggregateSessionRows`
- `src/wire.ts`：请求/响应类型、`readJsonBody`、`UsageError`、`writeJson/writeError`
- `src/shared.ts`：`dayKey/hourKey/daysInRange/providerOf/modelNameOf/shiftDayKey`（零依赖，客户端也 import）
- `src/trust-fence.ts`：路由信任围栏；`src/context-types.ts`：宿主契约镜像

客户端半（React 18，改后刷新页面即生效）：
- `src/client/index.tsx`：注册 locale、主面板（`UsageStatsPanelPage`，含返回按钮 + 页面标题）、插件详情页 slot、侧边栏 `sidebar.panellist` 入口、输入区 dock 覆盖（`StatsLineEnhanced` / `StatsActivityEntry` / `StatsUsageEntry`）、玻璃效果注册
- `src/client/UsageStatsPanel.tsx`：主面板（范围选择、导出、自动刷新、两段确认重建、汇总卡、热力图、趋势图、模型/供应商环图+列表、会话用量、底部偏好开关）
- `src/client/UsageStatsPanel.module.css`：全部样式（`--usage-*` 统一尺度 + DSH 令牌）
- `src/client/SessionUsage.tsx`、`Donut.tsx`、`ChartTip.tsx`、`Deferred.tsx`、`format.ts`、`csv.ts`、`api.ts`（含 20 s TTL 缓存、`fetchRangeCached`、`rebuildStats`）、`locales.ts`（zh / en / zh-TW）、`StatsLineEnhanced.tsx` + `stats-line-core.ts` + `stats-line-state.ts`、`glass.ts`、`stat-dialog.ts`、`stats-icon.tsx`

测试：`tests/` 共 39 个文件（459 项）。重点：`panel.spec.tsx`（含自定义浮层 DOM 断言）、`visual-scale.spec.ts`（样式尺度守卫，含选中态与窄屏网格断言）、`page-chrome.spec.ts`（含统一顶栏表面/浮层守卫）、`manifest-consistency.spec.ts`（含 engines.dsh 下界守卫）、`backend-hardening.spec.ts`、`routes.spec.ts`（含 auth 准入断言）、`catch-up.spec.ts`、`store.spec.ts`、`store-sessions.spec.ts`、`collector*.spec.ts`、`query*.spec.ts`。

## 6. 验证方法（改完必跑）

```powershell
# 1) 类型 + 全量测试 + 构建（见上）
# 2) 实机 API（读取当前 DSH_WEB_URL；端口每次重启漂移）
& $node tools\verify-live.mjs
# 3) 独立日志重算（oracle）与对比
& $node tools/usage-panel-verify/oracle.mjs --out reports/usage-status-<YYYYMMDD>/oracle.json
# 4) 实机 GUI 设计校验（16 项：明/暗主题、1440/390 无横向溢出、卡片/区块样式、active chip 等）
$env:DSH_WEB_URL='http://127.0.0.1:<port>'
& $node tools/usage-panel-verify/verify-design.mjs
```

- 实机 GUI 校验用 `tools/usage-panel-publish/node_modules/playwright-core` + 系统 Chromium：`%LOCALAPPDATA%\ms-playwright\chromium-1234\chrome-win64\chrome.exe`。DSH 的 auth cookie 由 `.credentials.yaml` 的 `client-connection/browser-session` secret HMAC 生成（`verify-live.mjs` / `verify-design.mjs` 里有现成配方）。
- **部署到本机 profile**：直接拷贝 `lib\index.js`、`lib\client.js`、`lib\client-registry.js`、`lib\types\*`、`package.json`、`dsh.plugin.json` 到 `profiles\desktop\node_modules\dsh-usage-panel-plus\` 对应位置；**改了宿主半必须重启 DSH**（`tools\restart-host.ps1`），重启后端口会变，从运行时 `DSH_WEB_URL` 读新地址。改了 client 只需刷新页面（或在 Playwright 里重新加载）。
- 0.3.1 实机结果：verify-design **30/30**（统一卡片表面、无阴影/渐变、自定义浮层不位移且窄屏不遮挡操作按钮）；截图 `reports/usage-ui-shots/`：`v02-light.png`、`v02-dark.png`、`v02-narrow.png`、`v02-light-7d.png`、`v03-light-custom.png`、`v03-narrow-custom.png`、`verify-design.json`。0.3.0 的无凭据探针结果保持：POST/GET `/usage-panel-plus/api/status` 均 401。

## 7. 发布流程（下次发版照做）

1. 改 `package.json` 与 `dsh.plugin.json` 的 `version`；`NOTICE.md` 的 `dsh-usage-panel-plus@x.y.z`；`README.md` / `README_EN.md` 里的 `@x.y.z` 与 tests 徽标/命令里的测试数；`docs/ENHANCEMENTS.md` 补新版本条目与测试数。
2. `build` → `typecheck` → `vitest run` 全绿。
3. `git add -A && git commit`（写清根因/改动/验证数字）。
4. 推送：用凭据管理器里 `GitHub - https://api.github.com/SilverIodide42` 的 token 一次性 `git -c http.extraheader="Authorization: Basic <base64(user:token)>" push https://github.com/SilverIodide42/dsh-usage-panel-plus.git main:main`，再推 `vX.Y.Z:vX.Y.Z` tag（**不要**把 token 写进 remote / 不要向用户索要）。
5. **推 tag 后仓库自带 release workflow 会自动建 Release 并上传资产**，不要 `POST /releases`（会 422 already_exists）；用 `PATCH /repos/SilverIodide42/dsh-usage-panel-plus/releases/<id>` 更新 `name` / `body`。
6. 下载资产核对 sha256 与 GitHub `digest`，解包确认 `lib/index.js`、`lib/client.js` 与本地构建逐字节一致。
7. 市场 PR：复制 `tools\update-awesome-020.mjs` 为新版本号改 `BRANCH` / `tarball` / 文案后运行（需要 `GH_PUBLISH_TOKEN` 环境变量，即上面的 token）。
8. 同步本机 profile（见第 6 节）。

## 8. 已知限制 / 待办（不是 bug，别重复排查）

- **面板只统计本机 DSH 产生的调用**：脚本直连 provider（如 qwen-eval 评测脚本）、其他机器/工具、插件未运行时的 title 调用、日志已删除且未记录过的调用，都不在面板里；provider 后台是账号级总量，两者天然不等。
- **会话用量维度只覆盖日志仍在的会话**；日志被删的会话 Token 仍计入日/小时总量（`sessionCount` 会小于实际），UI 已披露。历史日/小时表冲突（旧域覆盖缺陷遗留）无法安全自动合并。
- **turn 计数仍有少量 live/重启边界缺口**（需持久高水位/turn 级去重）；Token 与请求数在 11-13 的实测中与 oracle 完全一致。
- **`reasoningTokens`**：是 `outputTokens` 的子集，面板公式不加它是正确的；qwen-eval 网关不返回该字段。
- 旧库 `usage_history.json` 自 2026-11-09 停更；面板现行数据在 `usage_panel_plus.json`。`days` 是主数；`hours` 只覆盖带小时位的样本，合计不等属正常。
- **不能给每个 profile 都装本插件**：`@deepseek-ai/dsh-storage-json` 单进程写者、跨进程 last-write-wins、无跨进程锁；所以靠一个实例按日志补扫其他 profile 的会话（见 0.1.3）。
- npm 发布未完成（缺用户 npm 登录）；市场条目以 awesome-dsh-plugin PR 为准。
- 子代理审计在本轮因模型额度 429 失败，之后是主代理手动审计的；新对话若想更彻底，可再派只读审计（可选）。

## 9. 踩过的坑（省时间）

- **PowerShell 数组展平**：`@(@('a','b'))` 会被展平成字符串数组，`$p[0]` 取到首字符 → 曾把 JSON 写坏；版本号/文本替换一律用 edit 工具或 `[IO.File]::ReadAllText/WriteAllText` 精确替换，改完 `ConvertFrom-Json` 验一遍。
- **`pnpm pack` 两次字节数相同但 sha256 不同**（tar 头带 mtime）；比对内容要解包逐文件比。仓库自带 release workflow 时推 tag 自动建 Release，别再 POST。
- **DOM 类选择器**：CSS Module 类名形如 `-hpfpa_card`；`[class*="_card"]` 会同时匹配 `_cardHead`/`_cardValue`/`_cardIconChip` 等子类 → 校验脚本要按 class token 结尾精确匹配（`[...el.classList].some(c => c.endsWith('_card'))`）。
- **宿主 Button 原语的 `.button{background:0 0}` 在插件样式之后注入**，同特异性会盖掉插件 `.segActive` 等状态背景 → 插件状态规则要加 `.group` / `.actions` 限定词提升特异性（不用 !important）。
- **DSH 深色主题**：手动切深色时 `prefers-color-scheme` 仍可能是 light，DSH 在 `<body>` 上写 `data-ds-dark-theme`；图表调色板必须用 `body[data-ds-dark-theme] .panel`。
- **分段控件选中态**：不要用 `--dsw-alias-bg-layer-1` 当 active chip 底色（亮色白 / 暗色 #232324 落在浅灰轨道上几乎看不见），也不要用实心 `--dsw-alias-button-primary-fill`（黑白反差太突兀）；DSH 自带 chip 用 `--dsw-alias-state-business-tertiary` 底 + `--dsw-alias-state-business-primary` 文字（可 70% 混 `--dsw-alias-label-primary` 增强可读性），悬停底色混入 6% primary，并保留 `.group .segActive:hover:not(:disabled)` 覆盖 hover 洗色。窄屏下 8 个范围 chip 单行会被压到逐字折行，≤460px 改 4 × 2 grid。
- **CSS Module 自定义属性作用域**：`--usage-*` 原来只定义在 `.panel` 上；独立页的页头 `.topBar` 是 `.panel` 的兄弟（`.page > header + .panel`），所以页头里的 `var(--usage-radius-frame)` / `var(--usage-fill-frame)` 解析为空，`background` 整个声明失效、圆角变 0。共享尺度必须定义在 `.page, .panel`（或只给页头挂它自己的变量），测试断言 `block('.panel')` 对组合选择器仍能匹配。
- **DSH 路由准入与 engines**：DSH 0.3.0-rc.4 的 `WebRoute` 支持 `auth: 'required'`（默认）；插件 `webServer.register` 必须显式带 `auth: 'required'` 并把 `engines.dsh` 提到 `>=0.2.3`（旧版 `>=0.1.7` 的 peer 范围会允许无 auth 策略的宿主，触发市场目录披露）。`engines.dsh` 一旦存在即单独决定兼容性（忽略 peer），`semver.satisfies(..., includePrerelease:true)`，所以 `>=0.2.3` 接受 0.3.0-rc.4。无凭据探针返回 401 + `Cache-Control: no-store`；带 DSH cookie 的调用正常。
- **`getComputedStyle` 读自定义属性**返回已解析的 `#hex` / `rgb(...)`，不是 `color-mix(...)` 字面量。
- **`visual-scale.spec.ts` 守卫**：字体层级必须保持 `--usage-font-body:13px` / `--usage-font-meta:11px` / `--usage-font-title:15px`；`border-radius` 只能用 `var(--usage-*)` 或 {3px,4px,11px,50%}；`font-size` 字面量只能是 {10px,12px,14px,18px} 或 `var(--usage-*)`。改样式前先读这个测试。
- **`restart-host.ps1` 重启后端口变化**（这次 12606 → 8776 → 5723），之后从运行时 `DSH_WEB_URL` 读。
- **不要碰 profile 的 node_modules 做 pnpm install**；只手工拷贝文件。工作区外写入需要当前 `danger-full-access` 档位。
- **`git status` 里 `docs/QA.md` 的旧改动**已在 0.1.3 之前提交，当前工作树干净。

## 10. 新对话开场提示（可直接粘贴）

> 继续 `dsh-usage-panel-plus` 项目。先读 `tools/usage-panel-publish/HANDOFF.md`（交接文档）和仓库根 `AGENTS.md` 的「近期状态 / 2026-12-17 dsh-usage-panel-plus 0.2.0 发布」条目。当前版本 0.2.0 已发布并安装在本机 desktop profile。我要做的是：<写你的新需求>。

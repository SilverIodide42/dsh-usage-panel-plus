# dsh-usage-panel-plus — 项目交接文档（HANDOFF）

> 最后更新：2026-12-23 · 当前版本 **0.3.2** · 交接时状态：已发布并安装（tag `v0.3.2` → commit `b6ffcf5` / Release id 493108411（latest，资产已核对）/ 市场 PR #25614 open+mergeable / `test` 与 `release` CI 均成功；npm 未发布）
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

- **0.3.2（2026-12-23 发布，纳入 0.3.1 之后的全部本地改动）**：
  - **发布记录**：GitHub Release [v0.3.2](https://github.com/SilverIodide42/dsh-usage-panel-plus/releases/tag/v0.3.2)（id `493108411`，latest，已 PATCH 为 0.3.2 详细说明）；annotated tag `v0.3.2`（object `8bf561bf10ffb1db45edc22831c8a32466a8c98f`）→ 远端 commit `b6ffcf59f09bc54c6c1ab88c204183ffef0bf348`（`origin/main` 已快进并同步本地；提交 `release: 0.3.2 — UI refresh, resilience and export hardening`，73 files changed）。CI：`release` run `51100685948` 成功、`test` run `51100680057` 成功（均针对 `b6ffcf5`）。资产 `dsh-usage-panel-plus-0.3.2.tgz` **1,272,032 B / sha256 `b991178f85ad61737b175af671eca9f3a58052767523152af01dbb39ac792bc4`**；已重新下载核对 digest 一致，解包后 `lib/index.js`（116,419 B）、`lib/client.js`（261,132 B）、`lib/client-registry.js`（261,206 B）、`dsh.plugin.json` 与本地 0.3.2 构建逐字节相同（嵌入 `package.json` 版本 0.3.2，仅 pnpm pack 去掉 `prepublishOnly`）。市场：新建 PR [#25614](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/25614)（分支 `update-usage-panel-plus-0.3.2`，head `0d1c3a0cd5`，base `e62ba9cb`，仅把 `tarball:` v0.3.1→v0.3.2，diff +1/−1，open/mergeable，描述/分类不变；脚本 `tools/update-awesome-032.mjs`）。本机 profile 的 `package.json` / `dsh.plugin.json` / `README*.md` / `NOTICE.md` / `docs/design.md` / `lib/**` 已同步 0.3.2，与仓库一致；运行中的宿主进程仍需整体重启才加载新 `lib/index.js` 宿主半。发布前准备提交在本地为 `b34091d`，GitHub API 生成的远端等价提交树 SHA 相同（`d2ca5c18…`）但 SHA 为 `b6ffcf5`，本地 refs 已对齐远端；`docs/ENHANCEMENTS.md` 增加 0.3.2 变更段，README/NOTICE 安装版本引用更新为 0.3.2。npm 仍未发布（本机凭据只能走 GitHub API）。
  - **顶栏返回行移除**：去掉独立主面板顶部的整行返回/标题卡片（`header.backRow` / `.topBar`、返回按钮、品牌磁贴、标题副标题与「仅本机数据」胶囊），移除 `goBack` 历史重建与 `layout` 服务依赖，`inject` 只保留 `slots`/`locale`；`UsageStatsPanelPage` 顶部改为空的 `.topInset`（28px 高、`aria-hidden`、`data-window-drag`，仍由内容列自己的行承载窗口拖拽几何）；三份字典删除 `back`/`pageSubtitle`/`localOnly`，旧 CSS 规则与面板导航历史测试文件删除。
  - **工具栏左右统一风格**：左侧时间范围仍是轨道 + 胶囊；右侧「刷新 / 导出 CSV / 自动刷新 / 重建统计」从四个独立 outline 按钮改为同一款轨道（gap 2 / padding 3 / 边框 / 12px 圆角 / overlay 55% 底）中的四个 ghost 胶囊（28px 高、8px 内圆角、12px 字、92px 最小宽度，均带 `actionItem`）。自动刷新开启复用左侧选中态的 business tertiary 底 + 强调色文字 + 轻阴影 + 500 字重及 6% 悬停加深；重建统计确认态保留警示红底/字，但同样使用圆角、轻阴影与 500 字重。≤460px 时四个按钮与左侧网格呼应，排成 2 × 2、轨道宽与左组一致。`page-chrome.spec.ts` 新增轨道/空闲态/开启态/确认态/手机网格守卫，`panel.spec.tsx` 检查四个 `actionItem` 与自动刷新开关类切换；`tools/usage-panel-verify/verify-design.mjs` 增加左右轨道与空闲胶囊计算样式逐项相同、自动刷新开启态与选中范围芯片逐项相同、重建确认红胶囊及失焦取消、深色主题与 390px 2×2 检查。
  - **自定义日期选择重做**：弃用原生 `<input type="date">` 与旧 `.customRange` / `.dateInput` / `.customSep` 样式，新增纯函数 `date-range.ts`（严格日期校验、UTC 日历运算、周一开头固定六周网格、366 天边界）与 `DateRangePicker.tsx` 浮层月历。打开由「自定义」胶囊切换（`aria-haspopup="dialog"` / `aria-expanded`），预填当前已提交范围或当前预设对应的实际 from/to，**打开本身不提交范围、不发请求**；旧预设仍保持唯一选中胶囊，Custom 仅显示静默的 open 态。单月 340px 浮层沿用 12px 外圆角 / 8px 内圆角：上/下月导航（当月时禁用下月）、7 列周标题、固定 6 周日期格、过去可点 / 未来禁用、今天带强调色描边；第一次点击开始新草稿（清空结束日），第二次点击完成，更早的第二击自动翻转起止；端点用与工具栏一致的业务强调色选中胶囊，区间内用 50% 更浅底色，底部显示起止日期与「共 N 天」。超过 366 天时显示内联错误并禁用「应用」，改选合法日期后自动恢复；「应用」一次性设置自定义范围并关闭、切回唯一选中胶囊，取消 / Esc / 点击外部丢弃草稿，Esc 与取消把焦点还给触发按钮。≤460px 浮层锚定到整个 toolbar 下方、宽 318px 且不改变 toolbar 高度、右组按钮或首卡位置。
  - **日历锚点跟随「自定义」胶囊**：`UsageStatsPanel` 用 `useLayoutEffect` 测量触发按钮与弹层矩形，将弹层水平中心对准 Custom 胶囊中心（桌面实测 centerOffset 0、与胶囊底边间距 14px），并夹在 toolbar 内容盒内：手机端自动贴合内容区右侧，避免 340px 弹层越出视口；`resize` 与 `ResizeObserver` 在断点切换/工具栏重排时重算。CSS 回退以 `right: 0` 对齐组右缘（≤460px `right: 12px`），`DateRangePicker` 通过 `rootRef` 暴露弹层节点给面板定位。
  - **悬停详细标签全部重写**：
    - **三语文案**（en / zh / zh-TW）：重写 `rebuildHint`、`exportHint`、`autoRefreshHint`、`tokensHint`、`sessionsHint`、`cacheRateHint`、`comparePrev`、`topModelHint`、`noSessions`；新增 `tipTokens`/`tipRequests`/`tipCacheRate`/`tipTotalTokens`/`tipShare`/`tipModelContext`/`tipProviderContext`/`tipModelsHeading` 及 `hitRateUnavailable`/`modelHitRateHint`/`sessionHitRateHint`/`sessionIdHint`。模型/会话行内原先生硬的通用公式 title 改为带真实命中/未命中 Token 数的专属详情，无数据时明确显示「暂无缓存数据」；会话完整 ID 的 title 改为「会话 ID：…」。
    - **四类 ChartTip 统一结构**：标题（模型环为友好模型名 + `供应商 · 模型用量`；供应商环为供应商名 + `供应商用量`）/ 对齐的指标行（标签左、精确数值右，等宽数字）/ 细分隔线 + `模型明细` 标题 + `色块 / 名称（可换行）/ 精确 Token` 行。热力图 = 日期 + `Token 用量` / `请求数` / `缓存命中率`；趋势 = 日期或小时 + `Token 合计` / `缓存命中率` + 按模型明细；模型环 = 标题/副标题 + `Token 用量` / `占全部 Token` / `缓存命中率`；供应商环 = 标题/副标题 + `Token 用量` / `占全部 Token` + `N 个模型` 明细。所有旧 `label: value` 冒号拼接已移除。
    - **修复两个实机问题**：① `.tip` 经 portal 挂在 `document.body`，原先读不到仅在 `.page/.panel` 上定义的 `--usage-*`（计算圆角为 0px）；现于 `.tip` 本地重钉 radius/font/ink 五个 token，实机圆角 8px、配色正常。② `ChartTip` 视口夹取由「仅 panel 边界」改为「panel 与 viewport 的交集」，页面在 panel 内滚动后，较低的供应商/模型环 tooltip 会在空间不足时翻到锚点上方，不再挂出窗口底部（provider 实测 top 452..640 within 900）。
    - **顶栏悬停信息也统一接入 InfoTip**：新增 `src/client/InfoTip.tsx`（`cloneElement` 触发元素不添 wrapper，保留子元素原有事件如重建按钮的 blur-to-disarm，内部直接渲染 `ChartTip` portal）；四操作按钮（含新增说明的「刷新」）与六张指标卡标题、环比徽标全部改用同一 `.tip` 结构：`.tipTitle` + `.tipSub`（`操作说明` / `指标说明`）+ `.tipText` 正文，悬停/键盘聚焦均可显示，按钮失焦即隐藏。移除宿主 `Tooltip` 引入与顶栏全部原生 `title`；给「请求数量」「活跃天数」补齐 `requestsHint`/`activeDaysHint`，重写 `comparePrev` 为完整对比口径说明，新增 `refreshHint`/`tipMetricContext`/`tipActionContext`/`compareTipTitle` 三语键；`.cardHead`/`.cardDelta` 用 `cursor: help` 提示可悬停。
  - **全面测试与 Bug 审计修复（2026-12-22 晚）**：独立前端/后端只读审计 + 实机探索（详见 `docs/AUDIT-20261222.md`）。修复：CSV 公式注入（文本单元格中和前导 `=+-@`，数值列保持数字）、model 行补 `cacheHit/cacheMiss`；`.tip` 补全亮/暗 model/provider 色板与 swatch 圆角（此前 portal 内色块透明）；新增 `tip-layer.ts` 解决焦点 InfoTip + 另一目标 hover 同时出现两个 tooltip，并把 hover/focus 拆为独立持有；指标卡标题/环比徽标可键盘聚焦并写 `aria-describedby`；三语 `activeDaysHint` 改为仅 Token 用量日（与聚合一致）；`ChartTip` 窄屏横向回退 viewport 8px 边距；日历打开聚焦选中端、roving tabindex、←/→/↑/↓/Home/End/跨月键盘导航；All>366 天打开空草稿不再静默回填近 30 天；热力图窗口跨日刷新；客户端 TTL 缓存防旧响应覆盖刷新/重建（request seq + epoch）；`/range` 非对象/非字符串字段统一 400；trust fence `https` 显式 :443 精确匹配；启动历史周期 catch + `disposed` 守卫、`backfillConcurrency` 1..32 有限整数、`<1000` 年 key 补零；清理 6 个无用 locale key 与 `.customHint`。**未修复的高危审计项**（需较大采集/存储架构改造或产品口径决策）：采集器中途 abort/写失败重试重复累计；`/reset` 与实时 record 并发丢样/重复；多进程已 seen 外部会话后续追加不补扫；HMR 新旧 collector 全局互斥、reset 与 catch-up 交错、坏会话阻断升级；超视距长 tooltip 滚动、跨时区日键口径、CSV 200 会话截断/小时键列等。详见审计文档。
  - **验证与部署（至全面审计修复）**：Node 24 `tsc --noEmit` 0；**511 tests / 44 files 全绿**（新增 `csv-export` 3、`collector-options` 1、`api-cache` 3；`date-range` +1、`date-range-picker` +3、`hover-details` +2、`panel` +1、`chart-tip` +1、`trust-fence` +1、`routes` +2、`query` +2 等）。实机 `verify-design.mjs` **58/58** 通过（含图表 tooltip 色块非透明/3px、指标卡键盘聚焦 + aria-describedby/tipId 对应、六卡/四操作/对比徽标、深色、窄屏）；独立审计脚本 32/32（键盘/方向键/Home/End、外点丢弃、366/367、真实 CSV 下载、自动刷新持久化、重建 5s 撤防、错误恢复、乱序防覆盖、390/320/280px 视口边距、深色 InfoTip）。profile 已同步 `lib/client.js`（253,641 B，SHA-256 `F1F0001458D4…963C`）、`lib/client-registry.js`（253,715 B，SHA-256 `0C30240758F0…9FFC`）与 **`lib/index.js`（90,500 B，SHA-256 `9E069DFB5662…AB7`，宿主半需重启 DSH 才生效）**；新增备份 `backup/usage-panel-plus-pre-audit-fixes-20261222/`（含三文件），前序客户端备份保持不变。本次只改本机，不改变 RC4 热修未提交状态，也不更新市场 PR / 版本号。
  - **高风险一致性修复（2026-12-22 深夜，后续第二程）**：详见 `docs/AUDIT-20261222.md` 文末更新。① **扫描幂等/崩溃恢复**：`UsageStore` 新增 `journal` 写前基线表 + `applySessionSamples` 原子批提交；collector 单会话先完整读/折叠再写入，commit 阶段忽略 abort 完成整批并标 seen；行写失败按基线精确恢复 day/hour/session，回滚二次失败保留 journal 并在下次 apply 先恢复旧基线；`initialize()` 启动恢复未提交 journal、对已由 cursor 提交的行仅清日志；损坏/撕裂 journal fail-closed 不再静默重取快照。② **reset/live 串行**：`serializeWrite` 全进程 FIFO 写屏障覆盖 record*/title/mark*/reset；`resetWithBoundaries` 在 store ready 后调用时**同步**抓 live cursor 与 `ctx.sessions.list()` 的 handle.seq 再入队，在途 record 先完成并被重建补回、调用后到达事件排 wipe 之后保留；`markSeenSessions` 同一 `global.set` 原子写 day/hour/session seen + frontier。③ **多进程追加补扫**：cursor 新增 `foldedEventFrontiers`（count/lastSeq/stat）；已见安静外部日志增长时完整重折叠但仅提交新后缀（保留跨前缀 route/去重；seq 缺失按数组下标；fork 继承 route 参与但不产样本），sessions cursor 已覆盖时同步 session 行；旧 seen 无 frontier 会话做一次 session 表计数对账迁移（严格前缀匹配才补后缀，缺口不明只建基线）。④ 顺带加固：`globalThis` WeakMap per-store FIFO 扫描锁让 HMR 新 collector 排队等旧 fiber；`activeCycle` 防 boot/catch-up 重叠、reset 等待并让 ensure* 及时让出；移除 `status.error` 对 hour/session pass 的全局早退（坏日志不再阻断其他会话升级）；`resetSessionsForRebuild` 只清 `sessions|*` journal。对抗审查后补了 corrupt journal、fallback 仅在持久成功后更新、legacy 迁移、缺 seq 追加等回归。**仍保留边界**：旧 seen 无 frontier 且 session 行缺失/归因规则不一致时无法安全推断欠账，仅建基线；永久坏日志仍每轮重试并保留 error/ready=false（不阻断他人）；中危 7/8/9/10（超长 tooltip、跨时区、CSV 200 截断、小时桶 day 列）未动。
  - **验证与部署（至高风险一致性修复）**：Node 24 `tsc --noEmit` 0；**525 tests / 45 files 全绿**（新增 `tests/consistency-hardening.spec.ts` **14 项**：写失败回滚/二次回滚失败/commit abort/read abort/三类 journal 恢复/corrupt journal fail-closed/resetSessions 范围/wipe 中 live record/在途写顺序/HMR 扫描锁/tail 追加跨实例/重复 final/tail 写失败/legacy 对账/缺 seq 追加）。客户端 bundle 未变（仍需刷新）；profile 已同步新 **`lib/index.js`（115,500 B，SHA-256 `2104B773334B…C9A9`，宿主半需整体重启 DSH 生效）**。本轮修复前部署副本保存在 `backup/usage-panel-plus-pre-consistency-fixes-20261222/`（三文件，含 90,500 B 的审计版 index.js）；客户端哈希仍为 `client.js` 253,641 B `F1F0001458D4…963C`、`client-registry.js` 253,715 B `0C30240758F0…9FFC`。本次只改本机，不改变 RC4 热修未提交状态，也不更新市场 PR / 版本号。
  - **中危 7–10 修复（2026-12-22 第三程）**：详见 `docs/AUDIT-20261222.md` 文末「后续修复：中危 7–10」。① **超长 ChartTip**：`ChartTip` 清除旧内联 max-height 后量自然高度，超过面板∩视口可用高度时设 `maxHeight` 并夹 `top`（`top+maxHeight <= maxY`）；仅溢出提示加 `.tipScroll`（`overflow-y:auto; pointer-events:auto; overscroll-behavior:contain`）与 `data-dsh-usage-panel-plus-tip-scrollable="true"`。`tip-layer.ts` 新增 `requestTipClose`/`cancelTipClose`：存在可滚动提示时离开锚点延迟 220ms 关闭（普通短提示仍同步关闭），提示 mouseenter 取消、mouseleave 请求关闭；InfoTip/热力图/趋势图/模型环/供应商环全部接入并传 `onRequestClose`，InfoTip hover 与 focus 仍分区；`ChartTip` 忽略自身内部 scroll 事件。② **时区口径**：宿主新增 `POST /api/meta` → `UsageClock { today, timeZone, utcOffsetMinutes, now }`（`today = dayKey(宿主 now)`，不访问 store）；客户端 `fetchMeta` 启动时读取并替换 `browserClock()` 回退（旧宿主/失败静默回退，旧宿主实时验证仍 58/58）。日历禁用未来日与 `aria-current=date`、热力图窗口 `loadHeat` 改用宿主 `today`；`format.ts` 的 `dateTimeText(ms,timeZone)` / `shortDate(ms,now,timeZone)` 用 IANA 时区（无效回退本地），面板 CSV `lastSeen` 与会话列表日期传入宿主 `timeZone`。服务端 `resolveRange` 在 custom 格式/倒序/366 检查后拒绝 `from > today` 或 `to > today`（400，今天本身合法）。③ **CSV 会话截断披露**：新增 `sessionsReturned/sessionsTotal/sessionsTruncated/note` 列；summary 写返回数/精确总数/true|false；`sessionCount > sessions.length` 时紧跟 summary 写 `scope=notice` 行 `Session rows truncated: exported N of M sessions (top sessions by tokens). Summary totals cover all sessions.`；未截断不写 notice。仍保留 HTTP 200 上限，只做显式披露不是全量拉取。④ **CSV 小时桶**：新增 `granularity/hour/bucket` 列；summary 与 day 行带 `granularity`（day/hour）；`day` 永远 `YYYY-MM-DD`，小时模式 `hour=HH`、`bucket=YYYY-MM-DDTHH`，日模式 `hour` 空、`bucket=day`。
  - **验证与部署（至中危 7–10 修复）**：Node 24 `tsc --noEmit` 0；**541 tests / 48 files 全绿**（新增 `tip-scroll.spec.ts` 2、`format-timezone.spec.ts` 3、`host-clock-panel.spec.tsx` 1；`chart-tip` +2、`csv-export` +4、`routes` +3、`api` +1）。实机 `verify-design.mjs` **58/58**（旧宿主未重启无 `/meta`，客户端回退本地时钟）；独立临时实机探针 **7/7**（1280×200 矮视口真实趋势 tooltip：自然高 207px→`maxHeight=184px`/`scrollHeight=207>clientHeight=182`/`top=8,bottom=192≤192`，真实指针移入不关闭、wheel `scrollTop=25`（最大 25）、移出后关闭；真实「今日」预设 CSV 下载首行 `summary,hour,...`，day 行 `day=2026-12-22/hour=00/bucket=2026-12-22T00…`；summary 带 `sessionsReturned=21/sessionsTotal=21/sessionsTruncated=false`；零 pageerror；截图 `reports/usage-ui-shots/med-scroll-tip.png`）。profile 已同步三文件：`lib/client.js` **261,132 B** SHA-256 `FCE916776D6A…32B3`；`lib/client-registry.js` **261,206 B** SHA-256 `CF6F6B30E138…B975`；**`lib/index.js` 116,419 B SHA-256 `59F552C00502…600D`（宿主半 `/meta` 与新索引/重置逻辑需整体重启 DSH 生效）**。本轮修复前部署副本在 `backup/usage-panel-plus-pre-medium-fixes-20261222/`（三文件：旧 client 253,641 / registry 253,715 / index 115,500）。本次只改本机，不改变 RC4 热修未提交状态，也不更新市场 PR / 版本号。
- **0.3.1 + rc.4 热修（2026-12-19，已并入 0.3.2 发布）**：DSH 升到 `0.3.0-rc.4` 后，`@deepseek-ai/dsh-client-ui-primitives` 删掉了 `useAnchoredPosition`（只剩 `useAnchoredMaxHeight` 与 `useDismissOnOutsidePointer`），`src/client/stat-dialog.ts` 的导入在真实页面渲染会话统计药丸时抛 `TypeError: ... useAnchoredPosition is not a function`。修法：源码自持一个小型 `useAnchoredPosition`（固定定位测量、上/下侧、对齐、窗口边距与桌面壳顶栏 `--dsh-frame-top-clearance` 避让、scroll/resize 重测、ResizeObserver），只继续导入 rc.4 仍导出的 `useDismissOnOutsidePointer`；用本地 TypeScript + tsdown 重建 `lib/client.js`、`lib/client-registry.js` 并同步到 profile 的 node_modules\dsh-usage-panel-plus\lib（`lib/index.js` 未改）。新增 `tests/client-platform-compat.spec.ts` 锁死不得读取被删导出。回归：`tsc --noEmit` 0；**462 tests / 40 files**（须用 DSH 自带 Node 24——PATH 的 Node 26 实验性 localStorage 会干扰 jsdom 旧用例，属测试环境差异）；`tools/usage-panel-verify/verify-design.mjs` **30/30**，历史会话的药丸与 Token 用量弹层在 1440×900 内正常定位，零 pageerror。原 profile 两个 client 文件备份在 `backup/usage-panel-plus-0.3.1-rc4-hotfix-20261219/`。该修复已进入 0.3.2 的 main/tag 与发布 tarball，rc.4+ 宿主可安全升级。详报 `docs/reports/dsh-crash-recovery-20261219.md` 第 3 节。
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
- `src/client/index.tsx`：注册 locale、主面板（`UsageStatsPanelPage`，仅含 28px 顶部占位行，不含标题/返回行）、插件详情页 slot、侧边栏 `sidebar.panellist` 入口、输入区 dock 覆盖（`StatsLineEnhanced` / `StatsActivityEntry` / `StatsUsageEntry`）、玻璃效果注册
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

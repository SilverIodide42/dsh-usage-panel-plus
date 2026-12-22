/**
 * Usage panel dictionaries, registered into the DSH locale service. The keys
 * mirror the reasonix stats locale block (settings.stats.*) plus the PR#7503
 * additions ("Other", 180-day trend note); values are the same Chinese and
 * English copy with the zh-TW variant transliterated.
 */

/** The locale namespace this plugin owns. */
export const LOCALE_NS = 'usagePanelPlus'

/** The typed translator key union for the panel's locale seat. */
export type UsageStatsKey =
  | 'nav'
  | 'range'
  | 'rangePreset.today'
  | 'rangePreset.3'
  | 'rangePreset.7'
  | 'rangePreset.14'
  | 'rangePreset.30'
  | 'rangePreset.90'
  | 'rangePreset.all'
  | 'rangeCustom'
  | 'prevMonth'
  | 'nextMonth'
  | 'apply'
  | 'cancel'
  | 'refresh'
  | 'refreshHint'
  | 'retry'
  | 'customIncomplete'
  | 'customPickEnd'
  | 'customDays'
  | 'customTooLong'
  | 'rebuild'
  | 'rebuildConfirm'
  | 'rebuilding'
  | 'rebuildHint'
  | 'export'
  | 'exportHint'
  | 'exportFailed'
  | 'autoRefresh'
  | 'autoRefreshHint'
  | 'updatedAt'
  | 'loading'
  | 'tokens'
  | 'tokensHint'
  | 'tokensUnit'
  | 'cachedTokens'
  | 'hitRateShort'
  | 'hitRateNone'
  | 'hitRateLabel'
  | 'hitRateUnavailable'
  | 'modelHitRateHint'
  | 'sessionHitRateHint'
  | 'sessionIdHint'
  | 'sessions'
  | 'sessionsHint'
  | 'turnsShort'
  | 'requests'
  | 'requestsHint'
  | 'requestsShort'
  | 'activeDays'
  | 'activeDaysHint'
  | 'cacheRate'
  | 'cacheRateHint'
  | 'comparePrev'
  | 'compareTipTitle'
  | 'hitRateLegend'
  | 'topModel'
  | 'topModelHint'
  | 'tipTokens'
  | 'tipRequests'
  | 'tipCacheRate'
  | 'tipTotalTokens'
  | 'tipShare'
  | 'tipModelContext'
  | 'tipProviderContext'
  | 'tipModelsHeading'
  | 'tipMetricContext'
  | 'tipActionContext'
  | 'heatmap'
  | 'heatLess'
  | 'heatMore'
  | 'dailyTrend'
  | 'hourlyTrend'
  | 'trendLimited'
  | 'sessionUsage'
  | 'sessionUsageHint'
  | 'sessionTopModels'
  | 'sessionTruncated'
  | 'lastActive'
  | 'noSessions'
  | 'unknownRequests'
  | 'modelUsage'
  | 'modelUsageHint'
  | 'providerUsage'
  | 'providerUsageHint'
  | 'providerModels'
  | 'asOf'
  | 'empty'
  | 'cachePrecision'
  | 'cachePrecisionDesc'
  | 'tokenDetail'
  | 'tokenDetailDesc'
  | 'streamThroughput'
  | 'streamThroughputDesc'
  | 'stats.counts'
  | 'stats.tokensPerSecond'
  | 'stats.cacheHit'
  | 'stats.cacheMiss'
  | 'stats.dialog.title'
  | 'stats.dialog.usageTitle'
  | 'stats.dialog.llmTime'
  | 'stats.dialog.toolTime'
  | 'stats.dialog.ttft'
  | 'stats.dialog.speed'
  | 'message.turnUsage.count'
  | 'message.turnUsage.cacheHit'
  | 'message.turnUsage.input'
  | 'message.turnUsage.cacheRead'
  | 'message.turnUsage.cacheWrite'
  | 'message.turnUsage.output'

export const en: Record<UsageStatsKey, string> = {
  nav: 'Usage statistics',
  range: 'Time range',
  // Compact preset labels: the picker holds eight chips (seven spans + Custom),
  // and the spelled-out forms ("Last 14 days" ≈ 85px each) pushed the whole
  // toolbar past the panel's 960px column, so the button group wrapped onto a
  // second line. The Nd form is the standard range-picker convention and the
  // group carries `aria-label="Time range"`, so the shorthand is unambiguous.
  'rangePreset.today': 'Today',
  'rangePreset.3': '3d',
  'rangePreset.7': '7d',
  'rangePreset.14': '14d',
  'rangePreset.30': '30d',
  'rangePreset.90': '90d',
  'rangePreset.all': 'All',
  rangeCustom: 'Custom',
  prevMonth: 'Previous month',
  nextMonth: 'Next month',
  apply: 'Apply',
  cancel: 'Cancel',
  refresh: 'Refresh',
  refreshHint: 'Fetch the latest data for the current time range now.',
  retry: 'Retry',
  customIncomplete: 'Pick both dates.',
  customPickEnd: 'Pick an end date.',
  customDays: '{days} days',
  customTooLong: 'Choose a range of up to 366 days.',
  rebuild: 'Rebuild',
  rebuildConfirm: 'Rebuild?',
  rebuilding: 'Rebuilding',
  rebuildHint: 'Clear local statistics and replay every session log to rebuild them. Use this if the figures look wrong; you will be asked to confirm first.',
  export: 'Export CSV',
  exportHint: 'Download this time range as CSV, including the summary, daily, model, provider and session details.',
  exportFailed: 'Export failed',
  autoRefresh: 'Auto refresh',
  autoRefreshHint: 'Refresh automatically every 60 seconds while this page is visible; pauses while it is hidden and resumes when you return.',
  updatedAt: 'Updated at',
  loading: 'Loading',
  tokens: 'Token usage',
  tokensUnit: 'tokens',
  tokensHint: 'Total tokens recorded in this range on the provider-inclusive basis: uncached input + cached input + output. Web search is not included.',
  cachedTokens: 'cached',
  // The row's rate is a bare percentage with a "cache" glyph in front: the row
  // already has three numeric columns, so a spelled-out label would cost more
  // width than the figure it introduces. The glyph carries the meaning, the
  // accessible label and the tooltip carry the words.
  hitRateShort: '{rate}',
  hitRateNone: '—',
  hitRateLabel: 'Cache hit rate',
  hitRateUnavailable: 'No cache data for this item.',
  modelHitRateHint: 'Cache hit rate for this model: {rate} ({hit} cached tokens, {miss} uncached tokens).',
  sessionHitRateHint: 'Cache hit rate for this conversation: {rate} ({hit} cached tokens, {miss} uncached tokens).',
  sessionIdHint: 'Conversation ID: {id}',
  sessions: 'Sessions',
  sessionsHint: 'Conversations with at least one model call in this range. Turns count only completed turns; conversations whose logs were deleted cannot be recovered.',
  turnsShort: '{n} turns',
  requests: 'Requests',
  requestsHint: 'Model API requests recorded in this range; each API call counts once.',
  requestsShort: 'Requests',
  activeDays: 'Active days',
  activeDaysHint: 'Number of local calendar days with token usage in this range; each day counts once. Request- or turn-only days are not included.',
  cacheRate: 'Avg cache hit rate',
  cacheRateHint: 'Cached input tokens as a share of all input tokens (cache hits + misses) in this range.',
  comparePrev: 'The change compares this range with the previous period of equal length; no percentage is shown when the previous value is zero.',
  compareTipTitle: 'Comparison basis',
  hitRateLegend: 'Cache hit rate',
  topModel: 'Top model',
  topModelHint: 'Model with the most token usage in this range, ranked by total tokens rather than call count.',
  tipTokens: 'Token usage',
  tipRequests: 'Requests',
  tipCacheRate: 'Cache hit rate',
  tipTotalTokens: 'Total tokens',
  tipShare: 'Share of all tokens',
  tipModelContext: 'Model usage',
  tipProviderContext: 'Provider usage',
  tipModelsHeading: 'Model breakdown',
  tipMetricContext: 'About this metric',
  tipActionContext: 'About this action',
  heatmap: 'Activity heatmap',
  heatLess: 'Less',
  heatMore: 'More',
  dailyTrend: 'Daily token trend',
  hourlyTrend: 'Hourly token trend',
  trendLimited: 'Showing the latest {n} days',
  sessionUsage: 'Session usage',
  sessionUsageHint: '{n} sessions · only conversations whose logs still exist',
  sessionTopModels: 'Model breakdown',
  sessionTruncated: 'Showing the top {shown} of {total} sessions',
  lastActive: 'Last active',
  noSessions: 'No conversations with model calls in this range.',
  unknownRequests: '{n} requests without model attribution',
  modelUsage: 'Model usage',
  // The hints state only what the reader cannot infer from the rows themselves.
  // "Ranked by tokens" was carried by all three sections and is visible in the
  // descending token column; "hover a row to highlight it in the ring" described
  // an affordance the first hover demonstrates. Both came off, leaving the one
  // fact that is NOT visible: how many rows there are, and the coverage caveat.
  modelUsageHint: '{n} models',
  providerUsage: 'Provider usage',
  providerUsageHint: '{n} providers · open a row for its models',
  providerModels: '{n} models',
  asOf: 'As of',
  empty: 'No usage data in this time range yet. Token usage is recorded from the day the panel is installed, including a one-time scan of your existing sessions.',
  cachePrecision: 'Precise cache hit rate',
  cachePrecisionDesc: 'Show the cache hit rate with two decimals in the conversation bottom bar.',
  tokenDetail: 'Conversation token breakdown',
  tokenDetailDesc: 'Show total, cache hit/miss and output tokens in the conversation bottom bar.',
  streamThroughput: 'Streaming throughput',
  streamThroughputDesc: 'Show an estimated decode speed in the conversation bottom bar while a response streams, then the exact session figure once it settles.',
  'stats.counts': '{turns} turns · {steps} steps',
  'stats.tokensPerSecond': '{throughput} tok/s',
  'stats.cacheHit': 'Cache hit {percent}%',
  'stats.cacheMiss': 'Cache miss',
  'stats.dialog.title': 'Time & speed',
  'stats.dialog.usageTitle': 'Token usage',
  'stats.dialog.llmTime': 'LLM time',
  'stats.dialog.toolTime': 'Tool time',
  'stats.dialog.ttft': 'Mean TTFT',
  'stats.dialog.speed': 'Decode speed',
  'message.turnUsage.count': '{count} tok',
  'message.turnUsage.cacheHit': 'Cache hit',
  'message.turnUsage.input': 'Input',
  'message.turnUsage.cacheRead': 'Cache read',
  'message.turnUsage.cacheWrite': 'Cache write',
  'message.turnUsage.output': 'Output',
}

export const zh: Record<UsageStatsKey, string> = {
  nav: '使用统计',
  range: '时间范围',
  'rangePreset.today': '今日',
  'rangePreset.3': '3 天',
  'rangePreset.7': '7 天',
  'rangePreset.14': '14 天',
  'rangePreset.30': '30 天',
  'rangePreset.90': '90 天',
  'rangePreset.all': '全部',
  rangeCustom: '自定义',
  prevMonth: '上个月',
  nextMonth: '下个月',
  apply: '应用',
  cancel: '取消',
  refresh: '刷新',
  refreshHint: '立即重新获取当前时间范围的最新数据。',
  retry: '重试',
  customIncomplete: '请选择起止日期',
  customPickEnd: '请选择结束日期',
  customDays: '共 {days} 天',
  customTooLong: '最多选择 366 天的范围',
  rebuild: '重建统计',
  rebuildConfirm: '确认重建？',
  rebuilding: '重建中',
  rebuildHint: '清空本地统计并从头重放全部会话日志，用于修正异常数字。点击后需要再次确认。',
  export: '导出 CSV',
  exportHint: '将当前时间范围导出为 CSV，包含汇总、按天、模型、供应商和会话明细。',
  exportFailed: '导出失败',
  autoRefresh: '自动刷新',
  autoRefreshHint: '开启后每 60 秒自动获取最新数据；页面切到后台时暂停，返回后继续。',
  updatedAt: '更新于',
  loading: '加载中',
  tokens: 'Tokens 用量',
  tokensUnit: 'tokens',
  tokensHint: '当前范围内记录的 Token 总量，按服务商口径包含未命中缓存输入 + 缓存命中输入 + 输出，不含联网搜索。',
  cachedTokens: '缓存命中',
  hitRateShort: '{rate}',
  hitRateNone: '—',
  hitRateLabel: '缓存命中率',
  hitRateUnavailable: '暂无缓存数据',
  modelHitRateHint: '模型缓存命中率：{rate}（命中 {hit} Token，未命中 {miss} Token）',
  sessionHitRateHint: '会话缓存命中率：{rate}（命中 {hit} Token，未命中 {miss} Token）',
  sessionIdHint: '会话 ID：{id}',
  sessions: '会话数量',
  sessionsHint: '当前范围内产生过模型调用的会话数；轮次只统计已完成的回合。日志已删除的会话无法还原。',
  turnsShort: '{n} 轮',
  requests: '请求数量',
  requestsHint: '当前范围内记录的模型 API 调用次数，每次调用计 1 次。',
  requestsShort: '请求',
  activeDays: '活跃天数',
  activeDaysHint: '当前范围内有 Token 用量记录的本地日历天数，同一天只计一次；仅有请求或轮次的日期不计入。',
  cacheRate: '平均缓存命中率',
  cacheRateHint: '当前范围内缓存命中的输入 Token 占全部输入 Token（命中 + 未命中）的比例。',
  comparePrev: '涨跌百分比是当前范围相对上一个等长时间范围的变化；上期为零时不显示百分比。',
  compareTipTitle: '对比说明',
  hitRateLegend: '缓存命中率',
  topModel: '最常用模型',
  topModelHint: '当前范围内 Token 用量最高的模型，按 Token 总量排名，不按调用次数。',
  tipTokens: 'Token 用量',
  tipRequests: '请求数',
  tipCacheRate: '缓存命中率',
  tipTotalTokens: 'Token 合计',
  tipShare: '占全部 Token',
  tipModelContext: '模型用量',
  tipProviderContext: '供应商用量',
  tipModelsHeading: '模型明细',
  tipMetricContext: '指标说明',
  tipActionContext: '操作说明',
  heatmap: '活跃热力图',
  heatLess: '较少',
  heatMore: '较多',
  dailyTrend: '按天 Token 趋势',
  hourlyTrend: '按小时 Token 趋势',
  trendLimited: '仅显示最近 {n} 天',
  sessionUsage: '会话用量',
  sessionUsageHint: '{n} 个会话 · 仅含日志仍存在的会话',
  sessionTopModels: '模型明细',
  sessionTruncated: '仅显示前 {shown} 个会话（共 {total} 个）',
  lastActive: '最后活跃',
  noSessions: '当前范围内没有产生模型调用的会话。',
  unknownRequests: '{n} 个请求未归因到模型',
  modelUsage: '模型用量',
  modelUsageHint: '{n} 个模型',
  providerUsage: '各供应商用量',
  providerUsageHint: '{n} 个供应商 · 展开可见其模型',
  providerModels: '{n} 个模型',
  asOf: '统计截至',
  empty: '当前时间范围内暂无用量数据。Token 用量从本面板启用后开始累计，并会一次性回扫已有的历史会话。',
  cachePrecision: '精确缓存命中率',
  cachePrecisionDesc: '在会话底部信息栏以两位小数显示缓存命中率。',
  tokenDetail: '会话 Token 明细',
  tokenDetailDesc: '在会话底部信息栏显示总 Token、命中/未命中缓存与输出明细。',
  streamThroughput: '流式吞吐速度',
  streamThroughputDesc: '输出过程中在会话底部信息栏显示估算的解码速度，输出结束后回到会话累计的精确值。',
  'stats.counts': '{turns} 轮 · {steps} 步',
  'stats.tokensPerSecond': '{throughput} tok/s',
  'stats.cacheHit': '缓存命中 {percent}%',
  'stats.cacheMiss': '未命中缓存',
  'stats.dialog.title': '用时与速度',
  'stats.dialog.usageTitle': 'Token 用量',
  'stats.dialog.llmTime': 'LLM 用时',
  'stats.dialog.toolTime': '工具用时',
  'stats.dialog.ttft': '首 token 平均',
  'stats.dialog.speed': '解码速度',
  'message.turnUsage.count': '{count} tok',
  'message.turnUsage.cacheHit': '缓存命中',
  'message.turnUsage.input': '输入',
  'message.turnUsage.cacheRead': '缓存读取',
  'message.turnUsage.cacheWrite': '缓存写入',
  'message.turnUsage.output': '输出',
}

export const zhTW: Record<UsageStatsKey, string> = {
  nav: '使用統計',
  range: '時間範圍',
  'rangePreset.today': '今日',
  'rangePreset.3': '3 天',
  'rangePreset.7': '7 天',
  'rangePreset.14': '14 天',
  'rangePreset.30': '30 天',
  'rangePreset.90': '90 天',
  'rangePreset.all': '全部',
  rangeCustom: '自訂',
  prevMonth: '上個月',
  nextMonth: '下個月',
  apply: '套用',
  cancel: '取消',
  refresh: '重新整理',
  refreshHint: '立即重新取得目前時間範圍的最新資料。',
  retry: '重試',
  customIncomplete: '請選擇起止日期',
  customPickEnd: '請選擇結束日期',
  customDays: '共 {days} 天',
  customTooLong: '最多選擇 366 天的範圍',
  rebuild: '重建統計',
  rebuildConfirm: '確認重建？',
  rebuilding: '重建中',
  rebuildHint: '清空本機統計並從頭重放全部會話日誌，用於修正異常數字。點擊後需要再次確認。',
  export: '匯出 CSV',
  exportHint: '將目前時間範圍匯出為 CSV，包含彙總、每日、模型、供應商與會話明細。',
  exportFailed: '匯出失敗',
  autoRefresh: '自動重新整理',
  autoRefreshHint: '開啟後每 60 秒自動取得最新資料；頁面切到背景時暫停，返回後繼續。',
  updatedAt: '更新於',
  loading: '載入中',
  tokens: 'Tokens 用量',
  tokensUnit: 'tokens',
  tokensHint: '目前範圍內記錄的 Token 總量，依服務商口徑包含未命中快取輸入 + 快取命中輸入 + 輸出，不含聯網搜尋。',
  cachedTokens: '快取命中',
  hitRateShort: '{rate}',
  hitRateNone: '—',
  hitRateLabel: '快取命中率',
  hitRateUnavailable: '暫無快取資料',
  modelHitRateHint: '模型快取命中率：{rate}（命中 {hit} Token，未命中 {miss} Token）',
  sessionHitRateHint: '會話快取命中率：{rate}（命中 {hit} Token，未命中 {miss} Token）',
  sessionIdHint: '會話 ID：{id}',
  sessions: '會話數量',
  sessionsHint: '目前範圍內曾產生模型呼叫的會話數；輪次只計已完成的回合。日誌已刪除的會話無法還原。',
  turnsShort: '{n} 輪',
  requests: '請求數量',
  requestsHint: '目前範圍內記錄的模型 API 呼叫次數，每次呼叫計 1 次。',
  requestsShort: '請求',
  activeDays: '活躍天數',
  activeDaysHint: '目前範圍內有 Token 用量紀錄的本地日曆天數，同一天只計一次；僅有請求或輪次的日期不計入。',
  cacheRate: '平均快取命中率',
  cacheRateHint: '目前範圍內快取命中的輸入 Token 佔全部輸入 Token（命中 + 未命中）的比例。',
  comparePrev: '漲跌百分比是目前範圍相對上一個等長時間範圍的變化；上期為零時不顯示百分比。',
  compareTipTitle: '對比說明',
  hitRateLegend: '快取命中率',
  topModel: '最常用模型',
  topModelHint: '目前範圍內 Token 用量最高的模型，依 Token 總量排名，不依呼叫次數。',
  tipTokens: 'Token 用量',
  tipRequests: '請求數',
  tipCacheRate: '快取命中率',
  tipTotalTokens: 'Token 合計',
  tipShare: '佔全部 Token',
  tipModelContext: '模型用量',
  tipProviderContext: '供應商用量',
  tipModelsHeading: '模型明細',
  tipMetricContext: '指標說明',
  tipActionContext: '操作說明',
  heatmap: '活躍熱力圖',
  heatLess: '較少',
  heatMore: '較多',
  dailyTrend: '每日 Token 趨勢',
  hourlyTrend: '每小時 Token 趨勢',
  trendLimited: '僅顯示最近 {n} 天',
  sessionUsage: '會話用量',
  sessionUsageHint: '{n} 個會話 · 僅含日誌仍存在的會話',
  sessionTopModels: '模型明細',
  sessionTruncated: '僅顯示前 {shown} 個會話（共 {total} 個）',
  lastActive: '最後活躍',
  noSessions: '目前範圍內沒有產生模型呼叫的會話。',
  unknownRequests: '{n} 個請求未歸因到模型',
  modelUsage: '模型用量',
  modelUsageHint: '{n} 個模型',
  providerUsage: '各供應商用量',
  providerUsageHint: '{n} 個供應商 · 展開可見其模型',
  providerModels: '{n} 個模型',
  asOf: '統計截至',
  empty: '目前時間範圍內尚無用量資料。Token 用量自本面板啟用後開始累計，並會一次掃描既有的歷史會話。',
  cachePrecision: '精確快取命中率',
  cachePrecisionDesc: '在會話底部資訊欄以兩位小數顯示快取命中率。',
  tokenDetail: '會話 Token 明細',
  tokenDetailDesc: '在會話底部資訊欄顯示總 Token、命中/未命中快取與輸出明細。',
  streamThroughput: '串流吞吐速度',
  streamThroughputDesc: '輸出過程中在會話底部資訊欄顯示估算的解碼速度，輸出結束後回到會話累計的精確值。',
  'stats.counts': '{turns} 輪 · {steps} 步',
  'stats.tokensPerSecond': '{throughput} tok/s',
  'stats.cacheHit': '快取命中 {percent}%',
  'stats.cacheMiss': '未命中快取',
  'stats.dialog.title': '用時與速度',
  'stats.dialog.usageTitle': 'Token 用量',
  'stats.dialog.llmTime': 'LLM 用時',
  'stats.dialog.toolTime': '工具用時',
  'stats.dialog.ttft': '首 token 平均',
  'stats.dialog.speed': '解碼速度',
  'message.turnUsage.count': '{count} tok',
  'message.turnUsage.cacheHit': '快取命中',
  'message.turnUsage.input': '輸入',
  'message.turnUsage.cacheRead': '快取讀取',
  'message.turnUsage.cacheWrite': '快取寫入',
  'message.turnUsage.output': '輸出',
}

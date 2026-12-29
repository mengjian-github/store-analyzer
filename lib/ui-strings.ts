// The words the site's own code writes for a visitor: chrome, the tool's labels,
// states, errors and result vocabulary. Pages pass uiStringsFor(language) to
// client tools as props; a client component never imports lib/site-config.

export type UiStrings = {
  /** Header */
  skipToContent: string;
  headerRun: string;
  menu: string;
  closeMenu: string;
  footerIndependent: string;
  /** The URL tool */
  urlLabel: string;
  modeUrl: string;
  modePaste: string;
  modeFile: string;
  fileLabel: string;
  urlPlaceholder: string;
  urlHint: string;
  urlError: string;
  runLabel: string;
  runPending: string;
  retryLabel: string;
  moreOptions: string;
  moreOptionsOpen: string;
  sampleLabel: string;
  sampleUrlLabel: string;
  samplePasteLabel: string;
  sampleRunLabel: string;
  clearLabel: string;
  pagesLabel: string;
  pasteLabel: string;
  pagesHint: string;
  /** Working state */
  workingLabel: string;
  workingFetch: string;
  workingParse: string;
  workingMatch: string;
  progressLabel: string;
  cancelLabel: string;
  /** Results */
  resultsLabel: string;
  coverageLabel: string;
  coverageValue: string;
  scoreLabel: string;
  evidenceLabel: string;
  downloadJson: string;
  downloadCsv: string;
  compareLabel: string;
  compareEmpty: string;
  compareHint: string;
  compareReplace: string;
  runAgain: string;
  labelObserved: string;
  labelLikely: string;
  labelUnknown: string;
  tableCheck: string;
  tableReads: string;
  tableLabel: string;
  tableValue: string;
  tableEvidence: string;
  tablePage: string;
  emptyReport: string;
  /** Errors */
  errorNetwork: string;
  errorBlocked: string;
  errorTimeout: string;
  errorParse: string;
  errorGeneric: string;
  /** The paywall cards */
  paywallWaitTitle: string;
  paywallResultTitle: string;
  paywallResultBullets: string[];
  paywallTerms: string;
  paywallNotNow: string;
  paywallNow: string;
  paywallWorkaround: string;
};

const en: UiStrings = {
  skipToContent: "Skip to content",
  headerRun: "Run a report",
  menu: "Menu",
  closeMenu: "Close menu",
  footerIndependent: "Independent storefront analytics. Not affiliated with Shopify Inc.",

  urlLabel: "Store URL",
  modeUrl: "Store address",
  modePaste: "Paste HTML",
  modeFile: "Saved page file",
  fileLabel: "Saved page",
  urlPlaceholder: "https://allbirds.com",
  urlHint: "A public storefront address. We read its public pages only — no sign-in, nothing behind a login.",
  urlError: "Enter a public store address, for example https://allbirds.com.",
  runLabel: "Analyze the store",
  runPending: "Reading the store…",
  retryLabel: "Run the report again",
  moreOptions: "More options",
  moreOptionsOpen: "Fewer options",
  sampleLabel: "Try a sample",
  sampleUrlLabel: "Try the sample URL",
  samplePasteLabel: "Try the sample page",
  sampleRunLabel: "Analyze this store",
  clearLabel: "Clear",
  pagesLabel: "Pages to read",
  pasteLabel: "Paste page HTML",
  pagesHint: "How many public pages the run reads. More pages, more coverage.",

  workingLabel: "Working",
  workingFetch: "Reading the store’s public pages",
  workingParse: "Parsing the markup",
  workingMatch: "Matching what each row is built to see",
  progressLabel: "Report progress",
  cancelLabel: "Stop",

  resultsLabel: "Evidence report",
  coverageLabel: "Public pages read",
  coverageValue: "{n} of the pages requested",
  scoreLabel: "Evidence score",
  evidenceLabel: "Evidence",
  downloadJson: "Download JSON",
  downloadCsv: "Download CSV",
  compareLabel: "Compare with another run",
  compareEmpty: "No saved run to compare against yet — run a second report and save it.",
  compareHint: "Saved runs stay in this browser only.",
  compareReplace: "Use this as the comparison",
  runAgain: "Run the report again",
  labelObserved: "Observed",
  labelLikely: "Likely",
  labelUnknown: "Unknown",
  tableCheck: "Check",
  tableReads: "What it reads",
  tableLabel: "Label",
  tableValue: "Value",
  tableEvidence: "Evidence",
  tablePage: "Page",
  emptyReport: "Run the analyzer to build a report.",

  errorNetwork: "The store could not be reached — the request failed. Check the address and your connection, then run it again.",
  errorBlocked: "The store refused this read. Its server blocks automated requests, so nothing was inferred.",
  errorTimeout: "The store took too long to answer. Try fewer pages, or run it again later.",
  errorParse: "The response could not be parsed as a page. The store may be behind a redirect or a challenge page.",
  errorGeneric: "The run failed. Nothing was saved — run it again.",

  paywallWaitTitle: "Save this run and keep the history",
  paywallResultTitle: "You have the report — now keep every run",
  paywallResultBullets: [
    "Saved runs with change diffs over time",
    "Compare any two stores side by side",
    "Export history as JSON and CSV, kept on your account",
  ],
  paywallTerms: "then $19/mo · cancel anytime",
  paywallNotNow: "Not now",
  paywallNow: "Start Pro",
  paywallWorkaround: "Trim it: run fewer pages and compare the runs you keep.",
};

const zh: UiStrings = {
  ...en,
  urlPlaceholder: "https://allbirds.com",
  modeUrl: "店铺地址",
  modePaste: "粘贴 HTML",
  modeFile: "保存的页面文件",
  fileLabel: "保存的页面",
  urlHint: "填写公开的店铺地址。我们只读取它的公开页面——无需登录，不触及登录后的内容。",
  urlError: "请输入公开的店铺地址，例如 https://allbirds.com。",
  runLabel: "分析店铺",
  runPending: "正在读取店铺…",
  moreOptions: "更多选项",
  moreOptionsOpen: "收起选项",
  sampleLabel: "试试示例",
  sampleUrlLabel: "试试示例网址",
  samplePasteLabel: "试试示例页面",
  sampleRunLabel: "分析这个店铺",
  clearLabel: "清空",
  pagesLabel: "读取页数",
  pasteLabel: "粘贴页面 HTML",
  workingFetch: "正在读取店铺的公开页面",
  workingParse: "正在解析页面标记",
  workingMatch: "正在比对每一行要找的证据",
  resultsLabel: "证据报告",
  coverageLabel: "已读取的公开页面",
  evidenceLabel: "证据",
  downloadJson: "下载 JSON",
  downloadCsv: "下载 CSV",
  compareLabel: "与另一次运行对比",
  compareEmpty: "还没有可对比的运行——再跑一次报告并保存它。",
  compareHint: "保存的运行只留在这个浏览器里。",
  compareReplace: "用这次作为对比",
  runAgain: "重新运行报告",
  labelObserved: "已观察",
  labelLikely: "较可能",
  labelUnknown: "未知",
  tableCheck: "检查项",
  tableReads: "读取内容",
  tableLabel: "标签",
  tableValue: "值",
  tableEvidence: "证据",
  emptyReport: "运行分析器以生成报告。",
  errorNetwork: "无法访问该店铺——请求失败。请检查地址和网络连接后重试。",
  errorBlocked: "该店铺拒绝了这次读取。它的服务器拦截了自动请求，因此没有任何推断。",
  errorTimeout: "该店铺响应超时。请减少读取页数，或稍后重试。",
  errorParse: "响应无法解析为页面。店铺可能处于重定向或验证页之后。",
  errorGeneric: "运行失败。没有保存任何内容——请重试。",
  paywallResultTitle: "报告已生成——现在把每次运行都留存下来",
  paywallTerms: "之后 $19/月 · 随时取消",
  paywallNotNow: "暂不需要",
  paywallNow: "开通 Pro",
  paywallWorkaround: "精简一下：减少读取页数，只保存你要对比的运行。",
};

export function uiStringsFor(language: string | undefined): UiStrings {
  const code = String(language ?? "en").toLowerCase().split("-")[0];
  return code === "zh" || code === "cn" ? zh : en;
}

# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
- 2026-12-29 · 修复工作只针对三份已验证的预览文件做小范围改动，保留既有品牌、功能、安全配置和发布流程，并要求在 1440、768 和 320 宽度下验证键盘、菜单和工具交互。 — owner's words: "仅按指定版本原文件做下述小范围修复。保留原品牌、语言、页面路径、内链、SEO、无障碍、登录、定价、支付、权益、数据、统计、API、安全头及既有功能。不要改部署及后台配置。按既有质量和自动发布流程。用现有组件及局部样式，避免全局覆盖、固定列宽、裁切或隐藏溢出掩盖问题，桌面1440、平板768和手机320均验键盘、菜单和工具交互。 使用原预览的三份已验文件。四页每次只显示所选输入和一个主操作，保留输入并清除旧结果。粘贴、HTML 文件和本地样例留在设备。仅用户选择的公开 HTTPS 地址调用现有分析接口，保留真实网址成功验收和原有本地保护。根据网页实际提供的主题声明和商品报价展示证据，保留现有登录、权益及支付。 统一四个商店分析工具的输入切换，修复手机页头和报告取值。" — examples, not rules: 保留原品牌、语言、页面路径、内链、SEO、无障碍、登录、定价、支付、权益、数据、统计、API、安全头及既有功能; 不要改部署及后台配置 — why: 这是本轮修复的范围与验收要求，交给本次执行的代理处理即可。 (from owner)
- 2026-12-28 · 修复首页自动返修把本地内容发到服务器的问题；四个工具入口在内置样例、文本和文件时只用本机算法，网址模式仅按公开网址调用服务端，并按产品规格补上网址成功样例。 — owner's words: "修复首页自动返修误把本地内容发到服务器的问题。所有四个工具入口使用内置样例、文本和文件时均只用本机算法，保留本地的 CSV 与 JSON、文件读取和输入改变清旧结果。网址模式继续仅按公开网址调用服务端，保留安全拒绝和错误反馈。缺少网址成功样例沿产品规格补正，不能以任何本机内容发往服务端证明网址调用。" — examples, not rules: 四个工具入口; CSV 与 JSON; 公开网址 — why: 本地内容不应发往服务器，网址分析必须由真实的服务端调用证明。 (from owner)
- 2026-12-27 · 四个工具的示例、文件与粘贴输入走原本地浏览器分析器，网址分析仍用原接口；切换输入时清除旧报告但保留用户主动保存的对比。 — owner's words: "四个工具的示例、文件与粘贴用原本地分析器，网址仍用原接口。切换输入清除旧报告，保留用户主动保存的对比。" — why: 操作者要确保这次修复不改变既有分析路径和数据保留行为。 (from owner)
- 2026-12-26 · Store Analyzer keeps its dark brand, keeps all existing behavior and data intact (brand, language, paths, SEO, a11y, login, pricing, payments, entitlements, stats, API, security headers), and the fixes are small local ch — owner's words: "仅按当前项目正式源代码做下述小范围修复。保留原品牌、语言、页面路径、内链、SEO、无障碍、登录、定价、支付、权益、数据、统计、API、安全头及既有功能。不要改部署及后台配置。" — examples, not rules: 保留深色品牌; 保留数据和行为不改 — why: The operator asked for a scoped fix to the current project's official source only, explicitly listing what must be preserved and what must not change. (from owner)
- 2026-12-26 · On Store Analyzer, examples and explanations are visually secondary while prompt/hint contrast is raised. — owner's words: "提高提示对比，样例和说明次要。" — why: The operator asked to improve hint contrast while keeping samples and instructions subordinate. (from owner)

## Never do
_(none yet)_

## Product decisions
_(none yet)_

## Open issues
- 2026-12-29 · QA keeps finding: route-1:jtbd-e2e-failed:analyze:store-evidence-report:server_spec_never_called_its_route: this spec runs on the site's own backend, yet every sample produced a result without one request to the site's / — why: it blocked 3 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 3×] (from run_14b36f24-d25)
- 2026-12-28 · QA keeps finding: site-outcome:checkout-manage-missing: the site sells a subscription and its pricing page offers no way to manage or cancel it, on the page or in its menus (a control marked data-shipsite-billing-portal  — why: it blocked 2 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 2×] (from run_0481f30f-a16-infra-qa)
- 2026-12-28 · QA keeps finding: real-use-run:store-evidence-report: no file input for Local HTML file (data-tool-input="html-file"), in Chromium — why: it blocked 3 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 3×] (from run_0481f30f-a16-infra-qa)
- 2026-12-28 · 本设计阶段无法出图：render_draft 报 owner_browser_unavailable(cloud_browser_held)，首页首屏草稿（idle/ready/working/result 四态，两处外域片段已改为样例域）已保存但未渲染。 — why: 站长未开放本月 Cloudflare 浏览器额度，平台提示本阶段只继续 check_design／look_at_reference；草稿完整，浏览器恢复后可直接渲染。 (from run_a54a8803-c04-design)
- 2026-12-28 · QA keeps finding: route-1:jtbd-e2e-failed:analyze:store-evidence-report:tool-spec-url-sample-missing: Supply one approved public HTTPS URL success case for the server mode. Keep local examples, paste and files offline an — why: it blocked 2 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 2×] (from run_0e7b5848-a59-infra-qa)

## Lessons
- 2026-12-28 · check_design 的 components finding 只认设计文档正文（prose）里的组件说明一节，不认 variant_defaults、visual_recipe.css 或顶层 components 字段；正文需逐项写明 primary／secondary／not-ready／upload area／text input／select／slider 及状态。 — why: Store Analyzer 设计阶段连查三次仍报 components，把英文控件关键词写进 prose 的「组件」一节后立即 passes。 (from run_a54a8803-c04-design)

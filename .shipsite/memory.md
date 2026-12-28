# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
- 2026-12-27 · 四个工具的示例、文件与粘贴输入走原本地浏览器分析器，网址分析仍用原接口；切换输入时清除旧报告但保留用户主动保存的对比。 — owner's words: "四个工具的示例、文件与粘贴用原本地分析器，网址仍用原接口。切换输入清除旧报告，保留用户主动保存的对比。" — why: 操作者要确保这次修复不改变既有分析路径和数据保留行为。 (from owner)
- 2026-12-26 · Store Analyzer keeps its dark brand, keeps all existing behavior and data intact (brand, language, paths, SEO, a11y, login, pricing, payments, entitlements, stats, API, security headers), and the fixes are small local ch — owner's words: "仅按当前项目正式源代码做下述小范围修复。保留原品牌、语言、页面路径、内链、SEO、无障碍、登录、定价、支付、权益、数据、统计、API、安全头及既有功能。不要改部署及后台配置。" — examples, not rules: 保留深色品牌; 保留数据和行为不改 — why: The operator asked for a scoped fix to the current project's official source only, explicitly listing what must be preserved and what must not change. (from owner)
- 2026-12-26 · On Store Analyzer, examples and explanations are visually secondary while prompt/hint contrast is raised. — owner's words: "提高提示对比，样例和说明次要。" — why: The operator asked to improve hint contrast while keeping samples and instructions subordinate. (from owner)

## Never do
_(none yet)_

## Product decisions
_(none yet)_

## Open issues
- 2026-12-27 · QA keeps finding: route-1:jtbd-e2e-failed:analyze:store-evidence-report:server_spec_never_called_its_route: this spec runs on the site's own backend, yet every sample produced a result without one request to the site's / — why: it blocked 2 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 2×] (from run_df6fff1d-ae9-infra-qa)
- 2026-12-26 · QA keeps finding: real-use-run:store-evidence-report: no file input for Local HTML file (data-tool-input="html-file"), in Chromium — why: it blocked 2 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 2×] (from run_993563e3-ae3-infra-qa)

## Lessons
_(none yet)_

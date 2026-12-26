// The site's own stylesheet: the approved design recipe (from the plan's
// design direction, mirrored in lib/site-config.json's recipeCss) plus the
// classes the pages and the evidence report add on top of the layout kit.

const recipe = String.raw`
:root{--background:#151A20;--surface:#1F2630;--surface-alt:#272F3A;--line:#3A434F;--text:#F2F5F8;--text-quiet:#A9B4BF;--accent:#F2B33D;--on-accent:#17130A;--signal-observed:#7FB3C8;--signal-likely:#F2B33D;--signal-unknown:#A9B4BF;--error:#E5695E;--radius-panel:14px;--radius-control:9px;--font-display:'Saira Semi Condensed','Public Sans',sans-serif;--font-body:'Public Sans','Saira Semi Condensed',sans-serif;--font-mono:'IBM Plex Mono',ui-monospace,monospace;}
html{background:var(--background);color:var(--text);font-family:var(--font-body);font-size:17px;line-height:1.6;-webkit-font-smoothing:antialiased;}
h1,h2,h3{font-family:var(--font-display);font-weight:600;letter-spacing:-0.01em;color:var(--text);text-wrap:balance;}
p{text-wrap:pretty;}
a{color:var(--signal-observed);text-decoration:underline;text-underline-offset:3px;}
a:hover{color:#A6CDDD;}

.ss-bracket{display:inline-flex;align-items:baseline;gap:10px;border-left:4px solid var(--signal-unknown);border-radius:2px;padding:3px 0 3px 12px;animation:ss-bracket-in 200ms cubic-bezier(0.3,0,0.2,1);}
.ss-bracket[data-label="observed"]{border-left-color:var(--signal-observed);}
.ss-bracket[data-label="likely"]{border-left-color:var(--signal-likely);}
.ss-bracket[data-label="unknown"]{border-left-color:var(--signal-unknown);}
.ss-bracket .ss-snippet{font-family:var(--font-mono);font-size:13px;color:var(--text-quiet);word-break:break-all;}
@keyframes ss-bracket-in{from{transform:translateX(-6px);opacity:0;}to{transform:none;opacity:1;}}

.ss-tool{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius-panel);}
.ss-tool-more summary{color:var(--text-quiet);cursor:pointer;min-height:44px;display:flex;align-items:center;}
.ss-chip{background:var(--surface-alt);border:2px solid var(--line);color:var(--text);border-radius:var(--radius-control);min-height:44px;padding:0 16px;cursor:pointer;}
.ss-chip:hover{border-color:var(--signal-observed);}
.ss-chip[aria-pressed="true"]{border-color:var(--accent);color:var(--accent);}
.ss-status{color:var(--text-quiet);border-top:1px solid var(--line);}

/* The evidence tool's mode switch: a wrapped row of labelled buttons with
   real gaps (column-gap 24px, row-gap 14px) and a pressed state that differs
   in fill, border colour AND weight so selected reads apart from unselected. */
.sa-modes{display:flex;flex-wrap:wrap;gap:14px 24px;align-items:center;margin-top:8px;}
.sa-mode{background:var(--surface-alt);border:2px solid var(--line);color:var(--text);border-radius:var(--radius-control);min-height:44px;padding:0 18px;cursor:pointer;font:inherit;font-weight:500;letter-spacing:.01em;transition:background-color 120ms ease,border-color 120ms ease,color 120ms ease;}
.sa-mode:hover{border-color:var(--signal-observed);background:#1A2027;}
.sa-mode:active{background:#12171D;border-color:#12171D;transform:translateY(1px);}
/* The selected mode reads apart from the rest by border colour, text colour
   and weight — a tonal state, so the run button stays the one solid accent. */
.sa-mode.is-active,.sa-mode[aria-pressed="true"]{background:#1A2027;border-color:var(--accent);color:var(--accent);font-weight:700;box-shadow:inset 0 0 0 1px rgba(242,179,61,.35);}
.sa-mode.is-active:hover,.sa-mode[aria-pressed="true"]:hover{background:#1F2630;border-color:#D99E2B;color:#D99E2B;}
.sa-mode:focus-visible{outline:3px solid var(--accent);outline-offset:2px;}

/* Working state: one bar for the whole job plus stage chips that tick off. */
.sa-progress{position:relative;height:10px;background:var(--surface-alt);border:1px solid var(--line);border-radius:5px;overflow:hidden;}
.sa-progress-fill{height:100%;background:var(--accent);transition:width 240ms ease-out;}
.sa-stages{display:flex;flex-wrap:wrap;gap:8px 14px;list-style:none;margin:10px 0 0;padding:0;font-size:13px;color:var(--text-quiet);}
.sa-stages li{display:flex;align-items:center;gap:6px;}
.sa-stages li::before{content:"";width:8px;height:8px;border-radius:50%;background:var(--line);flex:none;}
.sa-stages li.is-done{color:var(--text);}
.sa-stages li.is-done::before{background:var(--signal-observed);}
.sa-stages li.is-current{color:var(--text);font-weight:600;}
.sa-stages li.is-current::before{background:var(--accent);}

/* Confidence chips in the result rows. */
.sa-chip{display:inline-block;font-size:13px;font-weight:600;border-radius:999px;padding:2px 10px;border:2px solid var(--line);background:var(--surface-alt);color:var(--text-quiet);}
.sa-chip-observed{border-color:var(--signal-observed);color:var(--signal-observed);}
.sa-chip-likely{border-color:var(--signal-likely);color:var(--signal-likely);}
.sa-chip-unknown{border-color:var(--signal-unknown);color:var(--signal-unknown);}
.ss-status[data-state="error"]{color:var(--error);}

button.ss-primary{background:var(--accent);color:var(--on-accent);border:0;border-radius:var(--radius-control);min-height:52px;font-weight:600;font-family:var(--font-body);padding:0 22px;cursor:pointer;}
button.ss-primary:hover{background:#D99E2B;}
button.ss-primary:active{background:#C08D22;transform:translateY(1px);}
button.ss-primary[aria-disabled="true"]{opacity:.45;cursor:not-allowed;transform:none;}
button.ss-secondary,.ss-secondary{background:transparent;color:var(--text);border:2px solid var(--line);border-radius:var(--radius-control);min-height:44px;padding:0 16px;cursor:pointer;}
button.ss-secondary:hover,.ss-secondary:hover{border-color:var(--signal-observed);background:#1A2027;}
button.ss-secondary:active{background:#12171D;}

input,select,textarea{background:var(--surface-alt);border:2px solid var(--line);border-radius:var(--radius-control);color:var(--text);min-height:44px;padding:10px 12px;font:inherit;}
input:hover,select:hover,textarea:hover{border-color:#4D5765;}
input:disabled,select:disabled,textarea:disabled{opacity:.5;cursor:not-allowed;}
select{appearance:none;background-image:linear-gradient(45deg,transparent 50%,var(--text-quiet) 50%),linear-gradient(135deg,var(--text-quiet) 50%,transparent 50%);background-position:calc(100% - 20px) 50%,calc(100% - 14px) 50%;background-size:6px 6px;background-repeat:no-repeat;}
:focus-visible{outline:3px solid var(--accent);outline-offset:2px;}

.ss-drop{background:var(--surface-alt);border:2px dashed var(--line);border-radius:var(--radius-control);padding:22px;min-height:96px;display:flex;flex-direction:column;gap:10px;align-items:flex-start;}
.ss-drop:hover{border-color:#4D5765;}
.ss-drop[data-over="true"]{border-color:var(--accent);border-style:solid;}

input[type=range]{appearance:none;background:transparent;border:0;padding:0;min-height:44px;width:100%;}
input[type=range]::-webkit-slider-runnable-track{height:6px;background:var(--surface-alt);border:1px solid var(--line);border-radius:3px;}
input[type=range]::-webkit-slider-thumb{appearance:none;width:22px;height:22px;border-radius:50%;background:var(--accent);border:2px solid var(--on-accent);margin-top:-9px;}
output.ss-range-value{font-variant-numeric:tabular-nums;color:var(--text);min-height:44px;display:inline-flex;align-items:center;}

table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;}
th{font-family:var(--font-display);font-weight:600;text-align:left;padding:10px 12px;border-bottom:2px solid var(--line);}
td{padding:10px 12px;vertical-align:top;}
tbody tr:nth-child(even){background:#232A34;}
caption{color:var(--text-quiet);text-align:left;padding:8px 0;}

.ss-media img{display:block;width:100%;height:auto;}
.ss-media figcaption{font-size:13px;color:var(--text-quiet);padding-top:10px;}
@media (prefers-reduced-motion: reduce){*{animation:none!important;transition:none!important;}}
`;

const additions = String.raw`
/* --- Evidence report (the tool's own output) --- */
.ss-report-head{display:flex;flex-wrap:wrap;gap:8px 24px;align-items:baseline;padding:0 0 14px;color:var(--text-quiet);font-size:14px;}
.ss-report-head .ss-report-url{font-family:var(--font-mono);color:var(--text);font-size:15px;word-break:break-all;}
.ss-rowlabel{font-family:var(--font-display);color:var(--text);white-space:nowrap;}
.ss-finding{color:var(--text);}
td.ss-evidence-cell{color:var(--text-quiet);font-size:14px;}
.ss-evidence-list{list-style:none;margin:0;padding:0;display:grid;gap:8px;}
.ss-evidence-list li{margin:0;}
.ss-evidence-list .ss-snippet{display:block;}
.ss-stages{display:flex;flex-wrap:wrap;gap:10px;align-items:center;color:var(--text-quiet);font-size:14px;}
.ss-stages li{list-style:none;display:inline-flex;align-items:center;gap:8px;}
.ss-stage-dot{width:10px;height:10px;border-radius:50%;background:var(--line);display:inline-block;}
li[data-stage="run"] .ss-stage-dot{background:var(--accent);animation:ss-pulse 1.2s ease-in-out infinite;}
li[data-stage="done"] .ss-stage-dot{background:var(--signal-observed);}
li[data-stage="run"]{color:var(--text);}
@keyframes ss-pulse{50%{opacity:.4;}}
.ss-progress{appearance:none;height:8px;border:0;background:var(--surface-alt);width:100%;border-radius:4px;overflow:hidden;}
.ss-progress::-webkit-progress-bar{background:var(--surface-alt);}
.ss-progress::-webkit-progress-value{background:var(--accent);transition:width 300ms;}
.ss-progress::-moz-progress-bar{background:var(--accent);}
.ss-actions-row{display:flex;flex-wrap:wrap;gap:12px;align-items:center;padding-top:14px;border-top:1px solid var(--line);}
.sa-linklike{background:none;border:0;padding:0;color:var(--signal-observed);font:inherit;cursor:pointer;text-decoration:underline;text-underline-offset:3px;text-align:left;}
/* The sample action reads as a control, not as body text: it keeps a real
   underline (thicker than the default 3px) so it still reads as a link. */
.sa-sample{text-decoration:underline;text-underline-thickness:2px;text-underline-offset:4px;}
.ss-inputmodes{display:flex;flex-wrap:wrap;gap:10px;padding-bottom:14px;}
.ss-field-hint{color:var(--text-quiet);font-size:14px;margin:6px 0 0;}
.ss-error-line{color:var(--error);font-size:15px;margin:10px 0 0;}
.ss-compare td,.ss-compare th{font-size:15px;}
.ss-count{font-variant-numeric:tabular-nums;}
.ss-page-updated{display:inline-block;color:var(--text-quiet);font-size:14px;}

/* /contact/ — one column of stacked fields: the label owns its own row, the
   control spans the field beneath it, and nothing but the field's own gap
   separates them. Scoped to this form so no other page's grid moves. */
.ss-contact{display:grid;grid-template-columns:minmax(0,1fr);gap:18px;max-width:44rem;}
.ss-contact .sa-field{display:grid;grid-template-columns:minmax(0,1fr);gap:6px;min-width:0;}
.ss-contact .sa-label,.ss-contact .sa-input{grid-column:1/-1;min-width:0;}
.ss-contact .sa-input,.ss-contact .sa-input-field,.ss-contact .sa-textarea{box-sizing:border-box;width:100%;min-width:0;}
.ss-contact .sa-input-field{min-height:46px;}
.ss-contact .sa-textarea{min-height:144px;}
.ss-contact .sa-actions{display:flex;flex-wrap:wrap;gap:14px;align-items:center;}
.ss-contact .sa-input:focus-visible,.ss-contact .sa-input-field:focus-visible,.ss-contact .sa-textarea:focus-visible{border-color:var(--accent);outline:3px solid var(--accent);outline-offset:2px;}

/* --- The page's first heading: one display size above the prose ---
   Contact's document head and every legal page's head used to sit at the body
   size (17-19px), so a later section title out-read the page's own h1. These
   two heads are the page's only h1; the shared heading scale (app/frame.css)
   sets every other heading, so this block styles just the two heads. */
.sa-doc-head h1,.ss-page-head h1{font-family:var(--font-display);font-weight:600;font-size:clamp(30px,4.4vw,46px);line-height:1.14;margin:0 0 14px;letter-spacing:-0.01em;text-wrap:balance;}
@media (min-width:900px){.sa-doc-head h1,.ss-page-head h1{font-size:clamp(40px,3.2vw,46px);}}
/* The head sits clear of the navigation and shares the page's left edge. */
.sa-doc-head,.ss-page-head{margin-block-start:clamp(32px,3vw,44px);}
.sa-doc-lede,.ss-page-head .ss-lede{max-width:68ch;margin:0 0 14px;}
.ss-page-head .ss-actions{margin-block-start:18px;}
/* The pricing page's manage/cancel subscription link: visible, near the plans. */
.ss-manage-plan{max-width:68ch;margin:18px auto 0;font-size:15px;color:var(--ss-muted,#9aa3b2);}
.ss-manage-plan a{color:var(--ss-accent,#7cc4ff);font-weight:600;text-decoration:underline;}
/* On a phone the header's secondary "Run a report" CTA duplicates the tool on
   the page and the menu's own links; it pushes the menu button off-screen.
   Hide it below 30rem: brand, account and menu keep the row. */
@container ss-nav (width < 30rem){
  .ss-header-cta{display:none;}
}
`;

export const recipeStyles = recipe + "\n" + additions;

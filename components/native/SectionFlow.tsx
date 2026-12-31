// Renders a page's approved copy (content/<key>.json) in the site's system:
// its sections in array order, a table as a real table, the FAQ inside the
// section that introduces it, and the one closing action back to the tool.
// The layout is the kit's; pages compose their own sections around it.

import type { ReactNode } from "react";
import { Section, Points, Faq, Closing } from "@/components/Layout";
import type { PageContent, PageSection, PageTable } from "@/lib/content";

const COPY_LINK = /\[([^\]]+)\]\((\/[^)\s]*|#[^)\s]*|https:\/\/[^)\s]+)\)/g;

/** Approved copy may link with [label](/path/): render it as a real link. */
function inlineCopy(text: string): ReactNode {
  if (!text.includes("](")) return text;
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(COPY_LINK)) {
    const at = match.index ?? 0;
    if (at > last) parts.push(text.slice(last, at));
    parts.push(<a key={`${at}-${match[1]}`} href={match[2]}>{match[1]}</a>);
    last = at + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

/** A copy table: a real table, scrolling inside its own frame on a phone. */
function SectionTable({ table }: { table: PageTable }) {
  return (
    <table>
      <caption>
        {table.caption ? <>{table.caption} </> : null}
        {table.lastCheckedAt ? (
          <span className="ss-caption-note">
            Checked{" "}
            <time dateTime={table.lastCheckedAt}>{table.lastCheckedAt}</time>
          </span>
        ) : null}
      </caption>
      <thead>
        <tr>
          {table.columns.map((column) => (
            <th key={column} scope="col">
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {table.rows.map((row, index) => (
          <tr key={index}>
            {row.cells.map((cell, index2) => (
              <td key={index2}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** One approved section, in its array position, with its parts in kind order. */
function PageSectionView({ section }: { section: PageSection }) {
  return (
    <Section id={section.id} title={section.title}>
      {inlineCopy(section.body)}
      {section.body2 ? <p>{inlineCopy(section.body2)}</p> : null}
      {section.items?.length ? (
        <Points items={section.items.map((item) => ({ title: item.title, text: item.body }))} />
      ) : null}
      {section.steps?.length ? (
        <Points ordered items={section.steps.map((step) => ({ title: step.title, text: step.body }))} />
      ) : null}
      {section.table ? <SectionTable table={section.table} /> : null}
      {section.image ? (
        <figure className="ss-figure">
          <img src={section.image.src} alt={section.image.alt} loading="lazy" />
          {section.image.caption ? <figcaption>{section.image.caption}</figcaption> : null}
        </figure>
      ) : null}
      {section.video ? (
        <figure className="ss-figure">
          <video src={section.video.src} controls preload="none" title={section.video.title} />
        </figure>
      ) : null}
    </Section>
  );
}

/** The page's sections in array order; the FAQ section also carries the page's questions. */
export function ContentSections({ content }: { content: PageContent }) {
  return content.sections.map((section) => (
    <div key={section.id} data-section={section.id}>
      <PageSectionView section={section} />
      {section.id === "faq" && content.faq?.length ? (
        <Section aria-label="Questions">
          <Faq items={content.faq.map((entry) => ({ question: entry.question, answer: entry.answer }))} />
        </Section>
      ) : null}
    </div>
  ));
}

/** The page's last section: one action, the tool's own verb, back to its anchor. */
export function ToolClosing({ href, title, line, action }: { href: string; title: string; line?: string; action: string }) {
  return (
    <Closing id="closing" title={title} line={line} action={<a className="ss-primary ss-button" href={href}>{action}</a>} />
  );
}

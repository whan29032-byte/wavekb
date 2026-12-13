import type { ReactNode } from "react";
import styles from "./research-body.module.css";

function inlineMarkup(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((part, index) =>
    part.startsWith("**") && part.endsWith("**")
      ? <strong key={index}>{part.slice(2, -2)}</strong>
      : part,
  );
}

type Block = { kind: "h2" | "h3" | "quote" | "hr" | "paragraph"; text: string }
  | { kind: "ol" | "ul"; items: Array<{ text: string; value?: number }> };

// A price or ratio such as 61.8% must never turn into item 61.
const ordered = /^(\d{1,6})(?:\.(?!\d)|[)、])\s*(\S.*)$/;
const unordered = /^[-*]\s+(\S.*)$/;

function blocksFor(lines: string[]): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length) blocks.push({ kind: "paragraph", text: paragraph.join("\n") });
    paragraph = [];
  };
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index].trim();
    if (!line) { flush(); continue; }
    if (/^#{1,2}\s+/.test(line)) {
      flush();
      blocks.push({ kind: line.startsWith("##") ? "h3" : "h2", text: line.replace(/^#{1,2}\s+/, "") });
      continue;
    }
    if (/^>\s+/.test(line)) { flush(); blocks.push({ kind: "quote", text: line.replace(/^>\s+/, "") }); continue; }
    if (/^(-{3,}|\*{3,})$/.test(line)) { flush(); blocks.push({ kind: "hr", text: "" }); continue; }
    const numbered = ordered.test(line);
    if (numbered || unordered.test(line)) {
      flush();
      const items = [];
      while (index < lines.length) {
        const match = lines[index].trim().match(numbered ? ordered : unordered);
        if (!match) { index--; break; }
        items.push(numbered ? { text: match[2], value: Number(match[1]) } : { text: match[1] });
        index++;
      }
      blocks.push({ kind: numbered ? "ol" : "ul", items });
      continue;
    }
    paragraph.push(lines[index]);
  }
  flush();
  return blocks;
}

function Prose({ lines }: { lines: string[] }) {
  return blocksFor(lines).map((block, index) => {
    if (block.kind === "hr") return <hr key={index} />;
    if ("items" in block) {
      const List = block.kind;
      return <List key={index}>{block.items.map((item, i) => <li key={i} value={item.value}>{inlineMarkup(item.text)}</li>)}</List>;
    }
    const Tag = block.kind === "quote" ? "blockquote" : block.kind === "paragraph" ? "p" : block.kind;
    return <Tag key={index}>{inlineMarkup(block.text)}</Tag>;
  });
}

type Section = { title: string; lines: string[] };

// Split by authored headings, not the editable draft model. Mixed imports,
// unrecognized fields and repeated headings must survive without default values.
function sectionsFor(body: string) {
  const sections: Section[] = [];
  let current: Section = { title: "", lines: [] };
  for (const line of body.replace(/\r\n?/g, "\n").split("\n")) {
    const heading = line.trim().match(/^【([^】]+)】$/);
    if (heading) {
      if (current.title || current.lines.some((value) => value.trim())) sections.push(current);
      current = { title: heading[1], lines: [] };
    } else current.lines.push(line);
  }
  if (current.title || current.lines.some((value) => value.trim())) sections.push(current);
  return sections;
}

function BodySection({ section: { title, lines } }: { section: Section }) {
  if (title === "分析对象") {
    const fields = lines.join("\n").trim().split("　");
    if (fields.every((field) => /^(品种|市场|周期|浪型|当前位置|方向)：.+$/.test(field))) {
      return <div>
        <h2 className="sr-only">{title}</h2>
        <dl className={styles.context}>
          {fields.map((field, i) => {
            const separator = field.indexOf("：");
            return <div key={i}><dt>{field.slice(0, separator)}</dt><dd>{field.slice(separator + 1)}</dd></div>;
          })}
        </dl>
      </div>;
    }
  }
  const lead = ["核心观点", "分析背景", "问题与当前判断", "复盘对象与原始判断"].includes(title);
  const question = ["希望讨论的问题", "需要讨论的问题", "希望得到的回答"].includes(title);
  return (
    <div className={styles.prose} data-lead={lead || undefined} data-question={question || undefined}>
      {title && <h2>{inlineMarkup(title)}</h2>}
      <Prose lines={lines} />
    </div>
  );
}

export function ResearchBody({ body, compact = false }: { body: string; compact?: boolean }) {
  const sections = sectionsFor(body);
  return (
    <div className={styles.body} data-compact={compact || undefined}>
      {sections.map((section, index) => {
        const next = sections[index + 1];
        const previous = sections[index - 1];
        if (isPair(previous, section)) return null;
        if (isPair(section, next)) return (
          <div key={index} className={styles.pair}>
            <BodySection section={section} />
            <BodySection section={next} />
          </div>
        );
        return <BodySection key={index} section={section} />;
      })}
    </div>
  );
}

function isPair(first?: Section, second?: Section) {
  return (first?.title === "首选计数" && second?.title === "备选计数")
    || (first?.title === "成立条件" && second?.title === "失效条件");
}

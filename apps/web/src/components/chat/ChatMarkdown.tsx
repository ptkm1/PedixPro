import { type ReactNode } from "react";

type Block =
  | { type: "code"; text: string }
  | { type: "heading"; level: number; text: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "table"; header: string[]; rows: string[][] }
  | { type: "paragraph"; text: string };

/** Marcador interno. Nunca vem do modelo; evita interpretar HTML. */
const LINE_BREAK = "\u0000br\u0000";

function normalize(source: string): string {
  return source
    .replace(/\r\n/g, "\n")
    .replace(/<br\s*\/?>\s*(?=\|)/gi, "\n")
    .replace(/<br\s*\/?>/gi, LINE_BREAK);
}

function splitRow(line: string): string[] {
  let raw = line.trim();
  if (raw.startsWith("|")) raw = raw.slice(1);
  if (raw.endsWith("|")) raw = raw.slice(0, -1);
  return raw.split("|").map((cell) => cell.trim());
}

function isPipeLine(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.startsWith("|") && trimmed.includes("|", 1);
}

function isTableSeparator(line: string): boolean {
  const cells = splitRow(line);
  return (
    cells.length >= 2 &&
    cells.every((cell) => /^:?-{3,}:?$/.test(cell.replace(/\s/g, "")))
  );
}

function takeTable(
  lines: string[],
  start: number,
): { block: Extract<Block, { type: "table" }> | null; next: number } {
  if (!isPipeLine(lines[start]?.trim() ?? "")) return { block: null, next: start };
  const chunk: string[] = [];
  let end = start;
  while (end < lines.length) {
    const trimmed = (lines[end] ?? "").trim();
    if (!trimmed || !isPipeLine(trimmed)) break;
    chunk.push(trimmed);
    end += 1;
  }
  const separator = chunk.findIndex(isTableSeparator);
  if (separator <= 0) return { block: null, next: start };
  const header = splitRow(chunk[0] ?? "");
  if (header.length < 2) return { block: null, next: start };
  const rows = chunk
    .slice(separator + 1)
    .filter((line) => !isTableSeparator(line))
    .map(splitRow);
  return { block: { type: "table", header, rows }, next: end };
}

function parseBlocks(source: string): Block[] {
  const blocks: Block[] = [];
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  let index = 0;

  const parseText = (chunk: string) => {
    const textLines = chunk.split("\n");
    let cursor = 0;
    let paragraph: string[] = [];
    let list: { ordered: boolean; items: string[] } | null = null;

    const flushParagraph = () => {
      if (!paragraph.length) return;
      blocks.push({ type: "paragraph", text: paragraph.join(" ") });
      paragraph = [];
    };
    const flushList = () => {
      if (!list) return;
      blocks.push({ type: "list", ordered: list.ordered, items: list.items });
      list = null;
    };

    while (cursor < textLines.length) {
      const trimmed = (textLines[cursor] ?? "").trim();
      if (!trimmed) {
        flushParagraph();
        flushList();
        cursor += 1;
        continue;
      }
      const table = takeTable(textLines, cursor);
      if (table.block) {
        flushParagraph();
        flushList();
        blocks.push(table.block);
        cursor = table.next;
        continue;
      }
      const heading = /^(#{1,3})\s+(.+)$/.exec(trimmed);
      if (heading?.[1] && heading[2]) {
        flushParagraph();
        flushList();
        blocks.push({
          type: "heading",
          level: heading[1].length,
          text: heading[2],
        });
        cursor += 1;
        continue;
      }
      const bullet = /^[-*]\s+(.+)$/.exec(trimmed);
      const ordered = /^\d+\.\s+(.+)$/.exec(trimmed);
      if (bullet?.[1] || ordered?.[1]) {
        flushParagraph();
        const isOrdered = Boolean(ordered);
        const item = (ordered?.[1] ?? bullet?.[1]) as string;
        if (!list || list.ordered !== isOrdered) {
          flushList();
          list = { ordered: isOrdered, items: [item] };
        } else {
          list.items.push(item);
        }
        cursor += 1;
        continue;
      }
      flushList();
      paragraph.push(trimmed);
      cursor += 1;
    }
    flushParagraph();
    flushList();
  };

  while (index < lines.length) {
    const line = lines[index] ?? "";
    if (line.trim().startsWith("```")) {
      const code: string[] = [];
      index += 1;
      while (index < lines.length && !(lines[index] ?? "").trim().startsWith("```")) {
        code.push(lines[index] ?? "");
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push({ type: "code", text: code.join("\n") });
      continue;
    }
    const text: string[] = [];
    while (index < lines.length && !(lines[index] ?? "").trim().startsWith("```")) {
      text.push(lines[index] ?? "");
      index += 1;
    }
    parseText(normalize(text.join("\n")));
  }

  return blocks;
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const parts = text.split(LINE_BREAK);
  return parts.flatMap((part, partIndex) => {
    const nodes = renderInlinePart(part, `${keyPrefix}-${partIndex}`);
    if (partIndex < parts.length - 1) {
      nodes.push(<br key={`${keyPrefix}-br-${partIndex}`} />);
    }
    return nodes;
  });
}

function renderInlinePart(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern =
    /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\)|\*[^*]+\*)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let index = 0;
  while ((match = pattern.exec(text))) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const token = match[0];
    const key = `${keyPrefix}-${index}`;
    if (token.startsWith("**")) {
      nodes.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("`")) {
      nodes.push(
        <code
          key={key}
          className="rounded bg-background/70 px-1 py-0.5 font-mono text-[0.85em]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("*")) {
      nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
    } else {
      const link = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(token);
      if (link?.[1] && link[2]) {
        nodes.push(
          <a
            key={key}
            href={link[2]}
            target="_blank"
            rel="noreferrer noopener"
            className="underline"
          >
            {link[1]}
          </a>,
        );
      }
    }
    last = match.index + token.length;
    index += 1;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export function ChatMarkdown({ text }: { text: string }) {
  const blocks = parseBlocks(text);
  if (!blocks.length) return null;
  return (
    <div className="space-y-2 break-words text-sm leading-relaxed">
      {blocks.map((block, index) => {
        const key = `b-${index}`;
        if (block.type === "code") {
          return (
            <pre
              key={key}
              className="overflow-x-auto rounded-md bg-background/70 p-2 font-mono text-xs"
            >
              <code>{block.text}</code>
            </pre>
          );
        }
        if (block.type === "heading") {
          const className =
            block.level === 1 ? "text-base font-semibold" : "text-sm font-semibold";
          return (
            <p key={key} className={className}>
              {renderInline(block.text, key)}
            </p>
          );
        }
        if (block.type === "list") {
          const ListTag = block.ordered ? "ol" : "ul";
          return (
            <ListTag
              key={key}
              className={
                block.ordered ? "list-decimal space-y-1 pl-5" : "list-disc space-y-1 pl-5"
              }
            >
              {block.items.map((item, itemIndex) => (
                <li key={`${key}-${itemIndex}`}>
                  {renderInline(item, `${key}-${itemIndex}`)}
                </li>
              ))}
            </ListTag>
          );
        }
        if (block.type === "table") {
          return (
            <div key={key} className="max-w-full overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr>
                    {block.header.map((cell, cellIndex) => (
                      <th
                        key={`${key}-h-${cellIndex}`}
                        className="border-b border-foreground/20 px-2 py-1.5 align-top font-semibold"
                      >
                        {renderInline(cell, `${key}-h-${cellIndex}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rowIndex) => (
                    <tr key={`${key}-r-${rowIndex}`}>
                      {block.header.map((_, cellIndex) => (
                        <td
                          key={`${key}-r-${rowIndex}-c-${cellIndex}`}
                          className="border-b border-foreground/10 px-2 py-1.5 align-top"
                        >
                          {renderInline(row[cellIndex] ?? "", `${key}-${rowIndex}-${cellIndex}`)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        return <p key={key}>{renderInline(block.text, key)}</p>;
      })}
    </div>
  );
}

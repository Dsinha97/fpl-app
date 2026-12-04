import type { ReactNode } from "react";

/**
 * A small markdown renderer that builds React elements and never sets HTML.
 * Model output is untrusted and the page holds the user's API key in storage,
 * so there is no dangerouslySetInnerHTML anywhere in the chat. Supports what
 * answers use: headings, paragraphs, flat lists, simple tables, bold, italic, inline
 * code and http(s) links. Anything else renders as plain text.
 */

const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\)|\*[^*\s][^*]*\*)/g;

function inline(text: string, keyBase: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    const key = `${keyBase}-${i}`;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={key}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code key={key} className="rounded-md bg-muted px-1 py-0.5 font-mono text-[0.9em]">
          {part.slice(1, -1)}
        </code>
      );
    }
    const link = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(part);
    if (link) {
      return (
        <a
          key={key}
          href={link[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary underline underline-offset-2 dark:text-primary"
        >
          {link[1]}
        </a>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) return <em key={key}>{part.slice(1, -1)}</em>;
    return part;
  });
}

function cells(line: string): string[] {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
}

/** A header row followed by a separator row such as `|---|:--:|`. */
function isTableStart(lines: string[], i: number): boolean {
  const sep = lines[i + 1];
  return (
    lines[i].trim().startsWith("|") &&
    sep !== undefined &&
    /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(sep)
  );
}

export function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  let i = 0;
  let n = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === "") {
      i++;
      continue;
    }

    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (heading) {
      blocks.push(
        <h3 key={n++} className="mt-4 text-base font-semibold first:mt-0">
          {inline(heading[2], `h${n}`)}
        </h3>,
      );
      i++;
      continue;
    }

    if (isTableStart(lines, i)) {
      const head = cells(lines[i]);
      const align = cells(lines[i + 1]).map((c) => (/^:-*:$/.test(c) ? "center" : /-:$/.test(c) ? "right" : "left"));
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(cells(lines[i]));
        i++;
      }
      const k = n++;
      blocks.push(
        <div key={k} className="mt-3 overflow-x-auto first:mt-0">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-border">
                {head.map((h, c) => (
                  <th key={c} className="px-2 py-1.5 font-semibold" style={{ textAlign: align[c] ?? "left" }}>
                    {inline(h, `th${k}-${c}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri} className="border-b border-border/60 last:border-0">
                  {head.map((_, c) => (
                    <td key={c} className="px-2 py-1.5 tabular-nums" style={{ textAlign: align[c] ?? "left" }}>
                      {inline(r[c] ?? "", `td${k}-${ri}-${c}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    const bullet = /^\s*[-*]\s+/;
    const numbered = /^\s*\d+[.)]\s+/;
    if (bullet.test(line) || numbered.test(line)) {
      const ordered = numbered.test(line);
      const re = ordered ? numbered : bullet;
      const items: string[] = [];
      while (i < lines.length && re.test(lines[i])) {
        items.push(lines[i].replace(re, ""));
        i++;
      }
      const Tag = ordered ? "ol" : "ul";
      blocks.push(
        <Tag key={n++} className={`mt-2 space-y-1 pl-5 first:mt-0 ${ordered ? "list-decimal" : "list-disc"}`}>
          {items.map((it, j) => (
            <li key={j}>{inline(it, `l${n}-${j}`)}</li>
          ))}
        </Tag>,
      );
      continue;
    }

    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^(#{1,4})\s+/.test(lines[i]) &&
      !isTableStart(lines, i) &&
      !bullet.test(lines[i]) &&
      !numbered.test(lines[i])
    ) {
      para.push(lines[i]);
      i++;
    }
    blocks.push(
      <p key={n++} className="mt-2 first:mt-0">
        {inline(para.join(" "), `p${n}`)}
      </p>,
    );
  }

  return <div className="break-words text-[15px] leading-relaxed">{blocks}</div>;
}

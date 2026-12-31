// AST Parser for Marginalia dual-output Markdown + LaTeX documents.
// Supports nested fenced divs (::: / ::::), display math ($$, equation, align, gather),
// TikZ blocks, GFM tables, lists, blockquotes, code blocks, and footnote definitions.

function parseAttrString(raw = "") {
  const attrs = { classes: [], id: null };
  let s = raw.trim();
  if (!s) return attrs;
  if (s.startsWith("{") && s.endsWith("}")) s = s.slice(1, -1).trim();

  // Match key="val", key='val', key=val, #id, .class, or bare class word
  const re = /([a-zA-Z_][\w-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s}]+))|#([^\s}]+)|\.([^\s}]+)|([a-zA-Z_][\w-]*)/g;
  let m;
  while ((m = re.exec(s)) !== null) {
    if (m[1]) {
      attrs[m[1]] = m[2] ?? m[3] ?? m[4] ?? "";
    } else if (m[5]) {
      attrs.id = m[5];
    } else if (m[6]) {
      attrs.classes.push(m[6]);
    } else if (m[7]) {
      attrs.classes.push(m[7]);
    }
  }
  return attrs;
}

const MATH_ENV_NAMES = ["equation", "equation*", "align", "align*", "gather", "gather*"];

function parseTableCells(line) {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);
  const cells = [];
  let cur = "";
  let inMath = false;
  let inCode = false;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === "\\" && i + 1 < trimmed.length) {
      cur += ch + trimmed[i + 1];
      i++;
      continue;
    }
    if (ch === "`" && !inMath) {
      inCode = !inCode;
      cur += ch;
    } else if (ch === "$" && !inCode) {
      inMath = !inMath;
      cur += ch;
    } else if (ch === "|" && !inMath && !inCode) {
      cells.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

function isTableSeparator(line) {
  const t = line.trim();
  if (!t.includes("-") || !t.includes("|")) return false;
  const cells = parseTableCells(t);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

export function parseDocument(markdown) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const footnotes = {};
  const blocks = parseBlocks(lines, footnotes);
  return { blocks, footnotes };
}

function parseBlocks(lines, footnotes) {
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Skip blank lines
    if (!line.trim()) {
      i++;
      continue;
    }

    // HTML / Markdown comment <!-- ... -->
    if (line.trim().startsWith("<!--")) {
      while (i < lines.length && !lines[i].includes("-->")) i++;
      i++;
      continue;
    }

    // Footnote definition: [^id]: text (supports indented continuation)
    const fnMatch = line.match(/^\[\^([^\]]+)\]:\s*(.*)$/);
    if (fnMatch) {
      const id = fnMatch[1].trim();
      const parts = [fnMatch[2]];
      i++;
      while (i < lines.length && (lines[i].startsWith("    ") || lines[i].startsWith("\t"))) {
        parts.push(lines[i].trim());
        i++;
      }
      footnotes[id] = parts.join(" ").trim();
      continue;
    }

    // Fenced code block: ``` or ~~~
    const codeMatch = line.match(/^(`{3,}|~{3,})\s*([^\n]*)$/);
    if (codeMatch) {
      const fence = codeMatch[1];
      const fenceChar = fence[0];
      const fenceLen = fence.length;
      const infoRaw = codeMatch[2].trim();
      let lang = "";
      let attrs = { classes: [], id: null };
      const braceIdx = infoRaw.indexOf("{");
      if (braceIdx !== -1) {
        lang = infoRaw.slice(0, braceIdx).trim();
        attrs = parseAttrString(infoRaw.slice(braceIdx));
      } else {
        lang = infoRaw.split(/\s+/)[0] || "";
      }
      const codeLines = [];
      i++;
      while (i < lines.length) {
        const closeRe = new RegExp(`^${fenceChar}{${fenceLen},}\\s*$`);
        if (closeRe.test(lines[i])) {
          i++;
          break;
        }
        codeLines.push(lines[i]);
        i++;
      }
      blocks.push({
        type: lang === "tikz" ? "tikz_code" : "code",
        lang,
        attrs,
        content: codeLines.join("\n"),
      });
      continue;
    }

    // Fenced div: ::: {.class #id title="..."} ... ::: (supports nested :::: fences)
    const divMatch = line.match(/^(:{3,})\s*(.*)$/);
    if (divMatch && divMatch[2].trim()) {
      const fenceLen = divMatch[1].length;
      const attrs = parseAttrString(divMatch[2].trim());
      const innerLines = [];
      let depth = 1;
      i++;
      while (i < lines.length) {
        const cur = lines[i];
        const openRe = /^:{3,}[ \t]+[^\s:]/;
        const closeRe = /^:{3,}[ \t]*$/;
        if (openRe.test(cur)) {
          // Track nested opening fence
          const innerOpen = cur.match(/^(:{3,})/);
          if (innerOpen) {
            depth++;
            innerLines.push(cur);
            i++;
            continue;
          }
        }
        if (closeRe.test(cur)) {
          depth--;
          if (depth === 0) {
            i++;
            break;
          }
          innerLines.push(cur);
          i++;
          continue;
        }
        innerLines.push(cur);
        i++;
      }
      // If outer fenceLen >= 3 and inner is simple text (like .marginstep), parse inner blocks
      const children = parseBlocks(innerLines, footnotes);
      if (attrs.classes.includes("part")) {
        blocks.push({
          type: "part",
          title: attrs.title || innerLines.join(" ").trim(),
          id: attrs.id || null,
          unnumbered: attrs.classes.includes("unnumbered"),
        });
        continue;
      }
      blocks.push({
        type: "div",
        fenceLen,
        attrs,
        children,
        raw: innerLines.join("\n"),
      });
      continue;
    }

    // Display math: $$ ... $$
    if (line.trim().startsWith("$$")) {
      const trimmed = line.trim();
      if (trimmed.length > 4 && trimmed.endsWith("$$")) {
        const content = trimmed.slice(2, -2).trim();
        blocks.push({
          type: "math_display",
          env: "display",
          numbered: false,
          label: null,
          content,
        });
        i++;
        continue;
      }
      const mLines = [];
      const firstRest = trimmed.slice(2).trim();
      if (firstRest) mLines.push(firstRest);
      i++;
      while (i < lines.length) {
        const t = lines[i].trim();
        if (t.endsWith("$$")) {
          const before = t.slice(0, -2).trim();
          if (before) mLines.push(before);
          i++;
          break;
        }
        mLines.push(lines[i]);
        i++;
      }
      blocks.push({
        type: "math_display",
        env: "display",
        numbered: false,
        label: null,
        content: mLines.join("\n").trim(),
      });
      continue;
    }

    // LaTeX display math environment: \begin{equation|equation*|align|align*|gather|gather*}
    const envOpen = line.trim().match(/^\\begin\{(equation\*?|align\*?|gather\*?)\}(.*)$/);
    if (envOpen && MATH_ENV_NAMES.includes(envOpen[1])) {
      const env = envOpen[1];
      const numbered = !env.endsWith("*");
      const mLines = [];
      const closeTag = `\\end{${env}}`;
      const tail = envOpen[2];
      if (tail.includes(closeTag)) {
        const inside = tail.slice(0, tail.indexOf(closeTag)).trim();
        mLines.push(inside);
        i++;
      } else {
        if (tail.trim()) mLines.push(tail);
        i++;
        while (i < lines.length) {
          if (lines[i].includes(closeTag)) {
            const before = lines[i].slice(0, lines[i].indexOf(closeTag));
            if (before.trim()) mLines.push(before);
            i++;
            break;
          }
          mLines.push(lines[i]);
          i++;
        }
      }
      const rawContent = mLines.join("\n").trim();
      const labels = [];
      const labelRe = /\\label\{([^}]+)\}/g;
      let lm;
      while ((lm = labelRe.exec(rawContent)) !== null) labels.push(lm[1].trim());
      blocks.push({
        type: "math_display",
        env,
        numbered,
        label: labels[0] || null,
        labels,
        content: rawContent,
      });
      continue;
    }

    // Standalone \part[*]{Title} with optional \label{...}
    const partLine = line.trim().match(/^\\part(\*?)\{([^}]+)\}(?:\s*\\label\{([^}]+)\})?$/);
    if (partLine) {
      blocks.push({
        type: "part",
        title: partLine[2].trim(),
        id: partLine[3] ? partLine[3].trim() : null,
        unnumbered: partLine[1] === "*",
      });
      i++;
      continue;
    }

    // Heading: # .. #### with optional {#id .unnumbered}
    const hMatch = line.match(/^(#{1,4})\s+(.+?)\s*$/);
    if (hMatch) {
      const level = hMatch[1].length;
      let text = hMatch[2].trim();
      let attrs = { classes: [], id: null };
      const attrTrail = text.match(/\s*\{([^}]+)\}\s*$/);
      if (attrTrail) {
        attrs = parseAttrString(attrTrail[1]);
        text = text.slice(0, attrTrail.index).trim();
      }
      // Also support trailing \label{...} inside heading
      const lblMatch = text.match(/\\label\{([^}]+)\}/);
      if (lblMatch) {
        if (!attrs.id) attrs.id = lblMatch[1].trim();
        text = text.replace(lblMatch[0], "").trim();
      }
      blocks.push({
        type: "heading",
        level,
        text,
        attrs,
        unnumbered: attrs.classes.includes("unnumbered"),
      });
      i++;
      continue;
    }

    // Horizontal rule
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      blocks.push({ type: "hr" });
      i++;
      continue;
    }

    // Blockquote: > ...
    if (line.trimStart().startsWith(">")) {
      const qLines = [];
      while (i < lines.length && lines[i].trimStart().startsWith(">")) {
        qLines.push(lines[i].replace(/^\s*>\s?/, ""));
        i++;
      }
      blocks.push({
        type: "blockquote",
        children: parseBlocks(qLines, footnotes),
      });
      continue;
    }

    // GFM Table
    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const header = parseTableCells(line);
      const sepCells = parseTableCells(lines[i + 1]);
      const align = sepCells.map((c) => {
        if (c.startsWith(":") && c.endsWith(":")) return "center";
        if (c.endsWith(":")) return "right";
        return "left";
      });
      const rows = [];
      i += 2;
      while (i < lines.length && lines[i].trim() && lines[i].includes("|")) {
        rows.push(parseTableCells(lines[i]));
        i++;
      }
      blocks.push({ type: "table", header, align, rows });
      continue;
    }

    // Unordered / Ordered list
    const listOpen = line.match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/);
    if (listOpen) {
      const { node, nextIndex } = parseList(lines, i, footnotes);
      blocks.push(node);
      i = nextIndex;
      continue;
    }

    // Standalone image line: ![alt](src){width="..."}
    const imgMatch = line.trim().match(/^!\[([^\]]*)\]\(([^)]+)\)(?:\{([^}]+)\})?$/);
    if (imgMatch) {
      blocks.push({
        type: "image",
        alt: imgMatch[1].trim(),
        src: imgMatch[2].trim(),
        attrs: parseAttrString(imgMatch[3] || ""),
      });
      i++;
      continue;
    }

    // Paragraph (consume until blank line or block starter)
    const pLines = [];
    while (i < lines.length) {
      const cur = lines[i];
      if (!cur.trim()) break;
      if (
        pLines.length > 0 &&
        (cur.match(/^#{1,4}\s+/) ||
          cur.match(/^(:{3,})\s*\S/) ||
          cur.match(/^(`{3,}|~{3,})/) ||
          cur.trim().startsWith("$$") ||
          cur.trim().match(/^\\begin\{(equation\*?|align\*?|gather\*?)\}/) ||
          cur.trimStart().startsWith(">") ||
          cur.match(/^\[\^([^\]]+)\]:/) ||
          cur.match(/^(\s*)([-*+]|\d+\.)\s+/))
      ) {
        break;
      }
      pLines.push(cur.trim());
      i++;
    }
    if (pLines.length > 0) {
      blocks.push({
        type: "paragraph",
        text: pLines.join(" "),
      });
    }
  }
  return blocks;
}

function parseList(lines, startIdx, footnotes) {
  const firstMatch = lines[startIdx].match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/);
  const baseIndent = firstMatch[1].length;
  const ordered = /\d+\./.test(firstMatch[2]);
  const items = [];
  let i = startIdx;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      // Allow single blank line if next non-empty line is indented under item
      let j = i + 1;
      while (j < lines.length && !lines[j].trim()) j++;
      if (j < lines.length) {
        const nextMatch = lines[j].match(/^(\s*)([-*+]|\d+\.)\s+/);
        if (nextMatch && nextMatch[1].length === baseIndent) {
          i = j;
          continue;
        }
      }
      break;
    }
    const m = line.match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/);
    if (m && m[1].length === baseIndent && /\d+\./.test(m[2]) === ordered) {
      const itemLines = [m[3]];
      i++;
      while (i < lines.length) {
        const cur = lines[i];
        if (!cur.trim()) break;
        const curList = cur.match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/);
        if (curList && curList[1].length <= baseIndent) break;
        const indentStripped = cur.slice(Math.min(cur.length, baseIndent + 2));
        itemLines.push(indentStripped);
        i++;
      }
      items.push(parseListItemContent(itemLines, footnotes));
    } else if (m && m[1].length > baseIndent) {
      const nested = parseList(lines, i, footnotes);
      if (items.length > 0) {
        items[items.length - 1].children.push(nested.node);
      }
      i = nested.nextIndex;
    } else {
      break;
    }
  }
  return { node: { type: "list", ordered, items }, nextIndex: i };
}

function parseListItemContent(itemLines, footnotes) {
  const hasNestedList = itemLines.some((l) => /^\s*([-*+]|\d+\.)\s+/.test(l));
  if (!hasNestedList) {
    return { text: itemLines.join(" ").trim(), children: [] };
  }
  const firstNested = itemLines.findIndex((l) => /^\s*([-*+]|\d+\.)\s+/.test(l));
  const leadText = itemLines.slice(0, firstNested).join(" ").trim();
  const children = parseBlocks(itemLines.slice(firstNested), footnotes);
  return { text: leadText, children };
}

/**
 * Shared inline tokenizer that protects math ($...$) and inline code (`...`)
 * BEFORE parsing bold, italic, links, images, citations, cross-refs, footnotes,
 * and [term]{.defi}.
 */
export function tokenizeInline(text = "") {
  const tokens = [];
  let i = 0;

  while (i < text.length) {
    // Escaped chars
    if (text[i] === "\\" && i + 1 < text.length) {
      const next = text[i + 1];
      if (next === "\\") {
        tokens.push({ type: "br" });
        i += 2;
        while (i < text.length && (text[i] === " " || text[i] === "\t")) i++;
        continue;
      }
      if (["$", "*", "_", "[", "]", "`"].includes(next)) {
        tokens.push({ type: "text", value: next });
        i += 2;
        continue;
      }
      // Print-only LaTeX page-style commands (outside inline code & math)
      const printCmdMatch = text.slice(i).match(/^\\(addcontentsline|markboth|fancypagestyle|addtocontents|thispagestyle|pagestyle|markright|pagenumbering|afterpage)(?![a-zA-Z])/);
      if (printCmdMatch) {
        const arity =
          printCmdMatch[1] === "addcontentsline"
            ? 3
            : ["markboth", "fancypagestyle", "addtocontents"].includes(printCmdMatch[1])
              ? 2
              : 1;
        let pos = i + printCmdMatch[0].length;
        let ok = true;
        for (let a = 0; a < arity; a++) {
          while (pos < text.length && /\s/.test(text[pos])) pos++;
          if (text[pos] !== "{") {
            ok = false;
            break;
          }
          let depth = 1;
          pos++;
          while (pos < text.length && depth > 0) {
            if (text[pos] === "\\" && pos + 1 < text.length) {
              pos += 2;
              continue;
            }
            if (text[pos] === "{") depth++;
            else if (text[pos] === "}") depth--;
            pos++;
          }
          if (depth !== 0) {
            ok = false;
            break;
          }
        }
        if (ok) {
          i = pos;
          continue;
        }
      }
      // LaTeX inline commands: \ref{}, \eqref{}, \autoref{}, \cite{}, \footnote{}, \textbf{}, \emph{}, \texttt{}, \defi{}
      const cmdMatch = text.slice(i).match(/^\\(eqref|autoref|ref|cite|footnote|textbf|emph|textit|texttt|defi|circled)\{([^}]*)\}/);
      if (cmdMatch) {
        // Handle balanced braces for commands like \footnote{...}
        const cmd = cmdMatch[1];
        const argStart = i + cmd.length + 2;
        let depth = 1;
        let p = argStart;
        while (p < text.length && depth > 0) {
          if (text[p] === "\\" && p + 1 < text.length) {
            p += 2;
            continue;
          }
          if (text[p] === "{") depth++;
          else if (text[p] === "}") depth--;
          p++;
        }
        const arg = text.slice(argStart, p - 1);
        i = p;
        if (cmd === "ref" || cmd === "eqref" || cmd === "autoref") {
          tokens.push({ type: "xref", style: cmd, target: arg.trim() });
        } else if (cmd === "cite") {
          const keys = arg.split(",").map((k) => k.trim()).filter(Boolean);
          tokens.push({ type: "cite", keys });
        } else if (cmd === "footnote") {
          tokens.push({ type: "inline_footnote", value: arg });
        } else if (cmd === "textbf") {
          tokens.push({ type: "strong", children: tokenizeInline(arg) });
        } else if (cmd === "emph" || cmd === "textit") {
          tokens.push({ type: "em", children: tokenizeInline(arg) });
        } else if (cmd === "texttt") {
          tokens.push({ type: "code", value: arg });
        } else if (cmd === "defi") {
          tokens.push({ type: "defi", value: arg });
        } else if (cmd === "circled") {
          tokens.push({ type: "circled", value: arg.trim() });
        }
        continue;
      }
    }

    // Inline code: `...`
    if (text[i] === "`") {
      const end = text.indexOf("`", i + 1);
      if (end !== -1) {
        tokens.push({ type: "code", value: text.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    // Inline math: $...$ (not $$)
    if (text[i] === "$" && text[i + 1] !== "$") {
      let end = i + 1;
      while (end < text.length) {
        if (text[end] === "\\" && end + 1 < text.length) {
          end += 2;
          continue;
        }
        if (text[end] === "$") break;
        end++;
      }
      if (end < text.length && text[end] === "$") {
        tokens.push({ type: "math", value: text.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    // Citation: [@key1; @key2]
    const citeMatch = text.slice(i).match(/^\[(@[^\]\s;,]+(?:\s*;\s*@[^\]\s;,]+)*)\]/);
    if (citeMatch) {
      const keys = citeMatch[1]
        .split(";")
        .map((s) => s.trim().replace(/^@/, ""))
        .filter(Boolean);
      tokens.push({ type: "cite", keys });
      i += citeMatch[0].length;
      continue;
    }

    // Footnote reference: [^id]
    const fnMatch = text.slice(i).match(/^\[\^([^\]]+)\]/);
    if (fnMatch) {
      tokens.push({ type: "footnote_ref", id: fnMatch[1].trim() });
      i += fnMatch[0].length;
      continue;
    }

    // Defined term: [term]{.defi} or [term]{.term}
    const defiMatch = text.slice(i).match(/^\[([^\]]+)\]\{\.(defi|term)\}/);
    if (defiMatch) {
      tokens.push({ type: "defi", value: defiMatch[1] });
      i += defiMatch[0].length;
      continue;
    }

    // Link: [label](url)
    const linkMatch = text.slice(i).match(/^\[([^\]]+)\]\(([^)]+)\)/);
    if (linkMatch) {
      tokens.push({
        type: "link",
        href: linkMatch[2].trim(),
        children: tokenizeInline(linkMatch[1]),
      });
      i += linkMatch[0].length;
      continue;
    }

    // Strong: **...**
    if (text[i] === "*" && text[i + 1] === "*") {
      const end = text.indexOf("**", i + 2);
      if (end !== -1) {
        tokens.push({ type: "strong", children: tokenizeInline(text.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
    }

    // Emphasis: *...*
    if (text[i] === "*" && text[i + 1] !== " " && text[i + 1] !== "*") {
      const end = findClosingDelimiter(text, i + 1, "*");
      if (end !== -1) {
        tokens.push({ type: "em", children: tokenizeInline(text.slice(i + 1, end)) });
        i = end + 1;
        continue;
      }
    }

    // Emphasis: _..._ (only at word boundaries so foo_bar stays intact)
    if (
      text[i] === "_" &&
      (i === 0 || /[\s([{"']/.test(text[i - 1])) &&
      text[i + 1] &&
      text[i + 1] !== " "
    ) {
      const end = findClosingDelimiter(text, i + 1, "_");
      if (end !== -1 && (end + 1 >= text.length || /[\s.,;:!?)\]}"']/.test(text[end + 1]))) {
        tokens.push({ type: "em", children: tokenizeInline(text.slice(i + 1, end)) });
        i = end + 1;
        continue;
      }
    }

    // Accumulate plain text until next potential token trigger
    const start = i;
    i++;
    while (i < text.length && !["\\", "`", "$", "[", "*", "_"].includes(text[i])) {
      i++;
    }
    tokens.push({ type: "text", value: text.slice(start, i) });
  }

  return tokens;
}

function findClosingDelimiter(text, start, delim) {
  let i = start;
  while (i < text.length) {
    if (text[i] === "\\" && i + 1 < text.length) {
      i += 2;
      continue;
    }
    if (text[i] === "$") {
      // Skip inline math inside emphasis
      i++;
      while (i < text.length && text[i] !== "$") {
        if (text[i] === "\\") i++;
        i++;
      }
      i++;
      continue;
    }
    if (text[i] === "`") {
      const e = text.indexOf("`", i + 1);
      if (e === -1) return -1;
      i = e + 1;
      continue;
    }
    if (text[i] === delim && text[i - 1] !== " ") {
      return i;
    }
    i++;
  }
  return -1;
}

export function slugify(text = "") {
  return text
    .toLowerCase()
    .replace(/\$[^$]*\$/g, "")
    .replace(/\\[a-zA-Z]+\{([^}]*)\}/g, "$1")
    .replace(/\\[a-zA-Z]+/g, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "section";
}

import fs from "node:fs";
import path from "node:path";

// Native LaTeX (.tex) -> Marginalia AST parser.
// Lets existing LaTeX books (using chapters/*.tex) compile directly into the
// same HTML/CSS/SVG web output as Markdown chapters without rewriting sources.

const BOX_ENVS = new Set(["physicalmeaning", "watchout", "workedexample", "goingfurther"]);
const THM_ENVS = new Set([
  "theorem", "prop", "proposition", "cor", "corollary",
  "lemna", "lemma", "definition", "axiom", "example", "exercise", "remark",
]);
const MATH_ENVS = new Set([
  "equation", "equation*",
  "align", "align*",
  "flalign", "flalign*",
  "gather", "gather*",
  "multline", "multline*",
]);
const RAW_CODE_ENVS = new Set(["lstlisting", "verbatim"]);

const EXT_TO_LANG = {
  ".py": "python",
  ".js": "javascript",
  ".mjs": "javascript",
  ".ts": "typescript",
  ".jsx": "jsx",
  ".tsx": "tsx",
  ".c": "c",
  ".h": "c",
  ".cpp": "cpp",
  ".cc": "cpp",
  ".hpp": "cpp",
  ".rs": "rust",
  ".go": "go",
  ".java": "java",
  ".jl": "julia",
  ".r": "r",
  ".sh": "bash",
  ".bash": "bash",
  ".tex": "latex",
  ".json": "json",
  ".yml": "yaml",
  ".yaml": "yaml",
  ".md": "markdown",
  ".css": "css",
  ".html": "html",
  ".sql": "sql",
  ".nb": "mathematica",
  ".m": "matlab",
};

function parseListingOptions(optStr = "") {
  const opts = { lang: "", caption: "", id: null };
  let i = 0;
  while (i < optStr.length) {
    while (i < optStr.length && /[\s,]/.test(optStr[i])) i++;
    if (i >= optStr.length) break;
    const eqIdx = optStr.indexOf("=", i);
    const commaIdx = optStr.indexOf(",", i);
    if (eqIdx === -1 || (commaIdx !== -1 && commaIdx < eqIdx)) {
      i = commaIdx === -1 ? optStr.length : commaIdx + 1;
      continue;
    }
    const key = optStr.slice(i, eqIdx).trim().toLowerCase();
    let valPos = eqIdx + 1;
    while (valPos < optStr.length && /\s/.test(optStr[valPos])) valPos++;
    let val = "";
    if (optStr[valPos] === "{") {
      const grp = readBalanced(optStr, valPos, "{", "}");
      if (grp) {
        val = grp.content;
        i = grp.end;
      } else {
        i = optStr.length;
      }
    } else {
      const end = optStr.indexOf(",", valPos);
      val = (end === -1 ? optStr.slice(valPos) : optStr.slice(valPos, end)).trim();
      i = end === -1 ? optStr.length : end + 1;
    }
    if (key === "language") opts.lang = val.trim().toLowerCase();
    else if (key === "caption") opts.caption = normalizeInlineTex(val);
    else if (key === "label") opts.id = val.trim();
  }
  return opts;
}

function trimListingBody(raw = "") {
  return raw.replace(/^\r?\n/, "").replace(/\r?\n[ \t]*$/, "");
}

function stripComments(tex) {
  const lines = tex.replace(/\r\n/g, "\n").split("\n");
  let rawEnv = null;
  return lines
    .flatMap((line) => {
      if (rawEnv) {
        if (new RegExp(`\\\\end\\{${rawEnv}\\}`).test(line)) {
          rawEnv = null;
        }
        return [line];
      }
      const beginMatch = line.match(/\\begin\{(lstlisting|verbatim)\}/);
      if (beginMatch && RAW_CODE_ENVS.has(beginMatch[1])) {
        const env = beginMatch[1];
        if (!new RegExp(`\\\\end\\{${env}\\}`).test(line)) {
          rawEnv = env;
        }
        return [line];
      }
      let i = 0;
      while (i < line.length) {
        if (line[i] === "\\" && i + 1 < line.length) {
          i += 2;
          continue;
        }
        if (line[i] === "%") {
          const before = line.slice(0, i);
          // Drop comment-only lines completely so they never introduce a TeX \par
          if (!before.trim()) return [];
          return [before];
        }
        i++;
      }
      return [line];
    })
    .join("\n");
}

function readBalanced(str, pos, openChar, closeChar) {
  while (pos < str.length && /\s/.test(str[pos])) pos++;
  if (str[pos] !== openChar) return null;
  let depth = 0;
  const start = pos + 1;
  for (let i = pos; i < str.length; i++) {
    if (str[i] === "\\" && i + 1 < str.length) {
      i++;
      continue;
    }
    if (str[i] === openChar) depth++;
    else if (str[i] === closeChar) {
      depth--;
      if (depth === 0) return { content: str.slice(start, i), end: i + 1 };
    }
  }
  return null;
}

function findMatchingEnvEnd(str, startAfterBegin, envName) {
  const escaped = envName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const tokenRe = new RegExp(`\\\\(begin|end)\\{${escaped}\\}`, "g");
  tokenRe.lastIndex = startAfterBegin;
  let depth = 1;
  let m;
  while ((m = tokenRe.exec(str)) !== null) {
    if (m[1] === "begin") depth++;
    else depth--;
    if (depth === 0) {
      return { content: str.slice(startAfterBegin, m.index), end: tokenRe.lastIndex };
    }
  }
  return { content: str.slice(startAfterBegin), end: str.length };
}

function normalizeInlineTex(raw = "") {
  let s = raw;
  // Convert autoref name prefixes into clean prose before \ref/\eqref
  s = s.replace(/\\equationautorefname~?\\eqref\{([^}]+)\}/g, "Eq. \\eqref{$1}");
  s = s.replace(/\\equationautorefname~?\\ref\{([^}]+)\}/g, "Eq. (\\ref{$1})");
  s = s.replace(/\\sectionautorefname~?\\ref\{([^}]+)\}/g, "Section \\ref{$1}");
  s = s.replace(/\\chapterautorefname~?\\ref\{([^}]+)\}/g, "Chapter \\ref{$1}");
  s = s.replace(/\\figureautorefname~?\\ref\{([^}]+)\}/g, "Figure \\ref{$1}");
  s = s.replace(/\\tableautorefname~?\\ref\{([^}]+)\}/g, "Table \\ref{$1}");
  // Convert \href{url}{label} outside math into Markdown link
  s = transformOutsideMath(s, (chunk) => {
    let c = chunk;
    c = c.replace(/\\href\{([^}]+)\}\{([^}]+)\}/g, "[$2]($1)");
    c = c.replace(/\\url\{([^}]+)\}/g, "[$1]($1)");
    c = c.replace(/\\tdplotsetmaincoords\{[^}]*\}\{[^}]*\}/g, "");
    // Print-only LaTeX page/layout commands (3-arg, 2-arg, 1-arg, 0-arg)
    c = c.replace(/\\addcontentsline\s*\{[^}]*\}\s*\{[^}]*\}\s*\{[^}]*\}/g, "");
    c = c.replace(/\\(?:markboth|fancypagestyle|addtocontents|setlength|addtolength|setcounter)\s*\{[^}]*\}\s*\{[^}]*\}/g, "");
    c = c.replace(/\\(?:pagestyle|thispagestyle|markright|stepcounter|refstepcounter|pagenumbering|afterpage|AtBeginShipoutNext|AtBeginShipout)\s*\{[^}]*\}/g, "");
    c = c.replace(/\\(?:pagebreak|nopagebreak|allowdisplaybreaks)(?:\[\d\])?/g, "");
    c = c.replace(/\\(?:newpage|clearpage|cleardoublepage|vfill|hfill|smallskip|medskip|bigskip|phantomsection|sloppy|fussy|tableofcontents|listoffigures|listoftables|itshape|bfseries|rmfamily|sffamily|ttfamily|normalfont|upshape|scshape|mdseries|protect)\b/g, "");
    c = c.replace(/\\noindent\b/g, "");
    c = c.replace(/\\par\b/g, " ");
    c = c.replace(/\\vspace\*?\{[^}]*\}/g, "");
    c = c.replace(/\\hspace\*?\{[^}]*\}/g, "");
    c = c.replace(/\\centering\b/g, "");
    c = c.replace(/\\raggedright\b/g, "");
    c = c.replace(/\\justifying\b/g, "");
    c = c.replace(/\\textcolor\{[^}]*\}\{([^{}]*)\}/g, "$1");
    c = c.replace(/\\color\{[^}]*\}/g, "");
    c = c.replace(/\\(?:small|footnotesize|scriptsize|normalsize|large|Large)\b/g, "");
    c = c.replace(/\\(?:newline|linebreak)\b/g, "\\\\");
    c = c.replace(/\\\\\*?(?:\[[^\]]*\])?/g, "\\\\");
    c = c.replace(/(?<!\\)\\ /g, " ");
    c = c.replace(/~/g, " ");
    c = c.replace(/``/g, "“").replace(/''/g, "”");
    c = c.replace(/---/g, "—").replace(/--/g, "–");
    c = c.replace(/\\%/g, "%").replace(/\\&/g, "&").replace(/\\#/g, "#");
    return c.replace(/\s+/g, " ");
  });
  return s.trim();
}

function isUnescaped(str, idx) {
  let backslashes = 0;
  let k = idx - 1;
  while (k >= 0 && str[k] === "\\") {
    backslashes++;
    k--;
  }
  return backslashes % 2 === 0;
}

function transformOutsideMath(str, fn) {
  let out = "";
  let i = 0;
  let buf = "";
  while (i < str.length) {
    if (str[i] === "$" && isUnescaped(str, i)) {
      if (buf) {
        out += fn(buf);
        buf = "";
      }
      let j = i + 1;
      while (j < str.length) {
        if (str[j] === "\\" && j + 1 < str.length) {
          j += 2;
          continue;
        }
        if (str[j] === "$") break;
        j++;
      }
      out += str.slice(i, Math.min(j + 1, str.length));
      i = j + 1;
      continue;
    }
    buf += str[i];
    i++;
  }
  if (buf) out += fn(buf);
  return out;
}

function extractLabel(body) {
  const m = body.match(/\\label\{([^}]+)\}/);
  if (!m) return { id: null, rest: body };
  return { id: m[1].trim(), rest: body.replace(m[0], "") };
}

/**
 * Extracts only a \label{...} at nesting depth 0 so theorem/remark environments
 * never steal labels belonging to nested equation/align/figure/table blocks.
 */
function extractTopLevelLabel(body) {
  let depth = 0;
  for (let i = 0; i < body.length; i++) {
    if (body[i] === "\\" && i + 1 < body.length) {
      if (body.startsWith("\\begin{", i)) {
        depth++;
        i += 6;
        continue;
      }
      if (body.startsWith("\\end{", i)) {
        depth = Math.max(0, depth - 1);
        i += 4;
        continue;
      }
      if (depth === 0 && body.startsWith("\\label{", i)) {
        const g = readBalanced(body, i + 6, "{", "}");
        if (g) {
          const rest = body.slice(0, i) + body.slice(g.end);
          return { id: g.content.trim(), rest };
        }
      }
      i++;
    }
  }
  return { id: null, rest: body };
}

function extractCaption(body) {
  const idx = body.indexOf("\\caption");
  if (idx === -1) return { caption: "", rest: body };
  const after = idx + "\\caption".length;
  const g = readBalanced(body, after, "{", "}");
  if (!g) return { caption: "", rest: body };
  const rest = body.slice(0, idx) + body.slice(g.end);
  return { caption: normalizeInlineTex(g.content), rest };
}

function extractIncludeGraphics(body) {
  const m = body.match(/\\includegraphics(?:\[[^\]]*\])?\{([^}]+)\}/);
  if (!m) return { src: "", rest: body };
  return { src: m[1].trim(), rest: body.replace(m[0], "") };
}

function parseTabular(content) {
  // Strip column spec {lcr...}
  let pos = 0;
  const spec = readBalanced(content, pos, "{", "}");
  const align = [];
  if (spec) {
    pos = spec.end;
    for (const ch of spec.content) {
      if (ch === "c") align.push("center");
      else if (ch === "r") align.push("right");
      else if (ch === "l" || ch === "p" || ch === "m" || ch === "b") align.push("left");
    }
  }
  const cleanBody = content
    .slice(pos)
    .replace(/\\(?:toprule|midrule|bottomrule|hline|cline\{[^}]*\}|cmidrule(?:\([^)]*\))?\{[^}]*\}|arraystretch|addlinespace(?:\[[^\]]*\])?)/g, "");

  const rawRows = splitTopLevel(cleanBody, "\\\\")
    .map((r) => r.trim())
    .filter(Boolean);
  if (rawRows.length === 0) return null;

  const parseRow = (rowStr) =>
    splitTopLevel(rowStr, "&").map((cell) => normalizeInlineTex(cell));

  const header = parseRow(rawRows[0]);
  const rows = rawRows.slice(1).map(parseRow);
  const colAlign = header.map((_, idx) => align[idx] || "left");
  return { type: "table", header, align: colAlign, rows };
}

function splitTopLevel(str, delim) {
  const parts = [];
  let cur = "";
  let braceDepth = 0;
  let inMath = false;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "\\" && i + 1 < str.length) {
      if (delim === "\\\\" && str[i + 1] === "\\" && braceDepth === 0 && !inMath) {
        parts.push(cur);
        cur = "";
        i++;
        continue;
      }
      cur += ch + str[i + 1];
      i++;
      continue;
    }
    if (ch === "$") inMath = !inMath;
    else if (ch === "{") braceDepth++;
    else if (ch === "}") braceDepth = Math.max(0, braceDepth - 1);

    if (delim === "&" && ch === "&" && braceDepth === 0 && !inMath) {
      parts.push(cur);
      cur = "";
      continue;
    }
    cur += ch;
  }
  parts.push(cur);
  return parts;
}

function parseListEnv(content, ordered) {
  // Inspect optional enumitem [...] before stripping (e.g. [label=\protect\circled{\arabic*}])
  let body = content;
  let listStyle = null;
  const opt = readBalanced(body, 0, "[", "]");
  if (opt) {
    const optText = opt.content;
    if (/\\circled\b/.test(optText)) listStyle = "circled";
    else if (/\\alph\*?/.test(optText)) listStyle = "alpha";
    else if (/\\roman\*?/.test(optText)) listStyle = "roman";
    body = body.slice(opt.end);
  }

  const items = [];
  const itemRe = /\\item(?:\s*\[([^\]]*)\])?/g;
  const positions = [];
  let depth = 0;
  let i = 0;
  while (i < body.length) {
    if (body.startsWith("\\begin{itemize}", i) || body.startsWith("\\begin{enumerate}", i)) {
      depth++;
      i += 15;
      continue;
    }
    if (body.startsWith("\\end{itemize}", i) || body.startsWith("\\end{enumerate}", i)) {
      depth = Math.max(0, depth - 1);
      i += 13;
      continue;
    }
    if (depth === 0) {
      itemRe.lastIndex = i;
      const m = itemRe.exec(body);
      if (m && m.index === i) {
        positions.push({
          start: m.index,
          after: m.index + m[0].length,
          hasOpt: m[1] !== undefined,
          optLabel: m[1] !== undefined ? m[1].trim() : "",
        });
        i = m.index + m[0].length;
        continue;
      }
    }
    i++;
  }

  for (let idx = 0; idx < positions.length; idx++) {
    const pos = positions[idx];
    const start = pos.after;
    const end = idx + 1 < positions.length ? positions[idx + 1].start : body.length;
    const chunk = body.slice(start, end).trim();
    if (!chunk) continue;
    const subBlocks = parseTexBlocks(chunk);
    const meta = {};
    if (pos.hasOpt) {
      if (pos.optLabel === "") meta.noMarker = true;
      else meta.customLabel = normalizeInlineTex(pos.optLabel);
    }
    if (subBlocks.length === 1 && subBlocks[0].type === "paragraph") {
      items.push({ text: subBlocks[0].text, children: [], ...meta });
    } else if (subBlocks.length > 0 && subBlocks[0].type === "paragraph") {
      items.push({ text: subBlocks[0].text, children: subBlocks.slice(1), ...meta });
    } else {
      items.push({ text: "", children: subBlocks, ...meta });
    }
  }
  return { type: "list", ordered, listStyle, items };
}

function flushParagraph(buf, blocks) {
  const cleaned = normalizeInlineTex(buf);
  if (cleaned) {
    blocks.push({ type: "paragraph", text: cleaned });
  }
}

const PRINT_ONLY_CMD_ARITY = new Map([
  ["addcontentsline", 3],
  ["markboth", 2],
  ["fancypagestyle", 2],
  ["addtocontents", 2],
  ["thispagestyle", 1],
  ["pagestyle", 1],
  ["markright", 1],
  ["pagenumbering", 1],
  ["afterpage", 1],
  ["AtBeginShipoutNext", 1],
  ["AtBeginShipout", 1],
]);

function stripPrintOnlyTexBlocks(tex) {
  let out = "";
  let i = 0;
  while (i < tex.length) {
    if (tex.startsWith("\\begin{", i)) {
      const nameGrp = readBalanced(tex, i + 6, "{", "}");
      if (nameGrp && RAW_CODE_ENVS.has(nameGrp.content.trim())) {
        const env = nameGrp.content.trim();
        const match = findMatchingEnvEnd(tex, nameGrp.end, env);
        out += tex.slice(i, match.end);
        i = match.end;
        continue;
      }
    }
    if (tex[i] === "\\") {
      let endName = i + 1;
      while (endName < tex.length && /[a-zA-Z]/.test(tex[endName])) endName++;
      const cmd = tex.slice(i + 1, endName);
      const arity = PRINT_ONLY_CMD_ARITY.get(cmd);
      if (arity && !/[a-zA-Z]/.test(tex[endName] || "")) {
        let pos = endName;
        let ok = true;
        for (let a = 0; a < arity; a++) {
          const grp = readBalanced(tex, pos, "{", "}");
          if (!grp) {
            ok = false;
            break;
          }
          pos = grp.end;
        }
        if (ok) {
          i = pos;
          continue;
        }
      }
    }
    out += tex[i];
    i++;
  }
  return out;
}

export function parseTexDocument(texSource, options = {}) {
  const clean = stripPrintOnlyTexBlocks(stripComments(texSource));
  const blocks = parseTexBlocks(clean, options.sourceDir || null);
  return { blocks, footnotes: {} };
}

function parseTexBlocks(src, sourceDir = null) {
  const blocks = [];
  let i = 0;
  let paraBuf = "";

  const flush = () => {
    if (paraBuf.trim()) flushParagraph(paraBuf, blocks);
    paraBuf = "";
  };

  while (i < src.length) {
    // Paragraph break on blank line
    if (src[i] === "\n") {
      let j = i + 1;
      while (j < src.length && (src[j] === " " || src[j] === "\t")) j++;
      if (src[j] === "\n") {
        flush();
        while (j < src.length && /\s/.test(src[j])) j++;
        i = j;
        continue;
      }
      paraBuf += " ";
      i++;
      continue;
    }

    // Display math $$ ... $$
    if (src.startsWith("$$", i)) {
      const end = src.indexOf("$$", i + 2);
      if (end !== -1) {
        flush();
        blocks.push({
          type: "math_display",
          env: "display",
          numbered: false,
          label: null,
          content: src.slice(i + 2, end).trim(),
        });
        i = end + 2;
        continue;
      }
    }

    // Display math \[ ... \]
    if (src.startsWith("\\[", i)) {
      const end = src.indexOf("\\]", i + 2);
      if (end !== -1) {
        flush();
        blocks.push({
          type: "math_display",
          env: "display",
          numbered: false,
          label: null,
          content: src.slice(i + 2, end).trim(),
        });
        i = end + 2;
        continue;
      }
    }

    // \part[*][short]{Title}
    const partMatch = src.slice(i).match(/^\\part(\*?)\s*/);
    if (partMatch && (src[i + partMatch[0].length] === "{" || src[i + partMatch[0].length] === "[")) {
      let pos = i + partMatch[0].length;
      const opt = readBalanced(src, pos, "[", "]");
      if (opt) pos = opt.end;
      const titleGrp = readBalanced(src, pos, "{", "}");
      if (titleGrp) {
        flush();
        const { id, rest } = extractLabel(titleGrp.content);
        let finalId = id;
        let nextIdx = titleGrp.end;
        const trail = src.slice(nextIdx).match(/^\s*\\label\{([^}]+)\}/);
        if (trail) {
          if (!finalId) finalId = trail[1].trim();
          nextIdx += trail[0].length;
        }
        blocks.push({
          type: "part",
          title: normalizeInlineTex(rest),
          id: finalId,
          unnumbered: partMatch[1] === "*",
        });
        i = nextIdx;
        continue;
      }
    }

    // Headings: \chapter, \section, \subsection, \subsubsection
    const secMatch = src.slice(i).match(/^\\(chapter|section|subsection|subsubsection)(\*?)\s*/);
    if (secMatch) {
      const levelMap = { chapter: 1, section: 2, subsection: 3, subsubsection: 4 };
      const afterCmd = i + secMatch[0].length;
      // Optional short title [...]
      let pos = afterCmd;
      const opt = readBalanced(src, pos, "[", "]");
      if (opt) pos = opt.end;
      const titleGrp = readBalanced(src, pos, "{", "}");
      if (titleGrp) {
        flush();
        const { id, rest } = extractLabel(titleGrp.content);
        let finalId = id;
        let nextIdx = titleGrp.end;
        // Also capture immediately following \label{...}
        const trail = src.slice(nextIdx).match(/^\s*\\label\{([^}]+)\}/);
        if (trail) {
          if (!finalId) finalId = trail[1].trim();
          nextIdx += trail[0].length;
        }
        blocks.push({
          type: "heading",
          level: levelMap[secMatch[1]],
          text: normalizeInlineTex(rest),
          attrs: { classes: secMatch[2] === "*" ? ["unnumbered"] : [], id: finalId },
          unnumbered: secMatch[2] === "*",
        });
        i = nextIdx;
        continue;
      }
    }

    // Standalone \label{...} right after heading/env
    if (src.startsWith("\\label{", i) && blocks.length > 0) {
      const g = readBalanced(src, i + 6, "{", "}");
      if (g) {
        const last = blocks[blocks.length - 1];
        if (last.attrs && !last.attrs.id) last.attrs.id = g.content.trim();
        i = g.end;
        continue;
      }
    }

    // \lstinputlisting[options]{path}
    if (src.startsWith("\\lstinputlisting", i) && !/[a-zA-Z]/.test(src[i + 16] || "")) {
      let pos = i + 16;
      const opt = readBalanced(src, pos, "[", "]");
      const opts = opt ? parseListingOptions(opt.content) : { lang: "", caption: "", id: null };
      if (opt) pos = opt.end;
      const fileGrp = readBalanced(src, pos, "{", "}");
      if (fileGrp) {
        flush();
        const relPath = fileGrp.content.trim();
        const ext = path.extname(relPath).toLowerCase();
        const lang = opts.lang || EXT_TO_LANG[ext] || "";
        let content = `% File not found: ${relPath}`;
        if (sourceDir) {
          const abs = path.resolve(sourceDir, relPath);
          if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
            content = fs.readFileSync(abs, "utf8").replace(/\r\n/g, "\n").replace(/\n$/, "");
          } else {
            console.warn(`[tex-parser] \\lstinputlisting file not found: ${relPath}`);
          }
        }
        blocks.push({
          type: "code",
          lang,
          attrs: { classes: [], id: opts.id, caption: opts.caption },
          content,
        });
        i = fileGrp.end;
        continue;
      }
    }

    // \tdplotsetmaincoords{a}{b} outside figure (attach to following tikzpicture if present)
    const tdMatch = src.slice(i).match(/^\\tdplotsetmaincoords\{[^}]*\}\{[^}]*\}/);
    if (tdMatch) {
      flush();
      const afterTd = i + tdMatch[0].length;
      const wsSkip = src.slice(afterTd).match(/^\s*/)[0].length;
      const nextIdx = afterTd + wsSkip;
      if (src.startsWith("\\begin{tikzpicture}", nextIdx)) {
        const match = findMatchingEnvEnd(src, nextIdx + "\\begin{tikzpicture}".length, "tikzpicture");
        blocks.push({
          type: "tikz_code",
          content: `${tdMatch[0]}\n${src.slice(nextIdx, match.end)}`,
        });
        i = match.end;
      } else {
        i = afterTd;
      }
      continue;
    }

    // \marginstep{title}{body}
    if (src.startsWith("\\marginstep", i) && !/[a-zA-Z]/.test(src[i + 11] || "")) {
      const t = readBalanced(src, i + 11, "{", "}");
      const b = t ? readBalanced(src, t.end, "{", "}") : null;
      if (t && b) {
        flush();
        blocks.push({
          type: "div",
          attrs: { classes: ["marginstep"], id: null, title: normalizeInlineTex(t.content) },
          children: parseTexBlocks(b.content),
          raw: b.content,
        });
        i = b.end;
        continue;
      }
    }

    // \marginfig[label]{content}{caption}
    if (src.startsWith("\\marginfig", i) && !/[a-zA-Z]/.test(src[i + 10] || "")) {
      let pos = i + 10;
      const lbl = readBalanced(src, pos, "[", "]");
      if (lbl) pos = lbl.end;
      const content = readBalanced(src, pos, "{", "}");
      const cap = content ? readBalanced(src, content.end, "{", "}") : null;
      if (content && cap) {
        flush();
        const inc = extractIncludeGraphics(content.content);
        const tikzMatch = content.content.match(/\\begin\{(tikzpicture|tikzcd|circuitikz)\}[\s\S]*?\\end\{\1\}/);
        const tdplotMatch = content.content.match(/\\tdplotsetmaincoords\{[^}]*\}\{[^}]*\}/);
        const attrs = {
          classes: ["marginfig"],
          id: lbl?.content.trim() || null,
          caption: normalizeInlineTex(cap.content),
        };
        const children = [];
        if (inc.src) {
          attrs.src = inc.src;
        } else if (tikzMatch) {
          const code =
            tikzMatch[1] === "tikzpicture" && tdplotMatch
              ? `${tdplotMatch[0]}\n${tikzMatch[0]}`
              : tikzMatch[0];
          children.push({ type: "tikz_code", content: code });
        }
        blocks.push({ type: "div", attrs, children, raw: content.content });
        i = cap.end;
        continue;
      }
    }

    // \begin{env} ... \end{env}
    if (src.startsWith("\\begin{", i)) {
      const nameGrp = readBalanced(src, i + 6, "{", "}");
      if (nameGrp) {
        const env = nameGrp.content.trim();
        const match = findMatchingEnvEnd(src, nameGrp.end, env);
        let body = match.content;

        // Display math environments
        if (MATH_ENVS.has(env)) {
          flush();
          const numbered = !env.endsWith("*");
          const labels = [];
          const lr = /\\label\{([^}]+)\}/g;
          let lm;
          while ((lm = lr.exec(body)) !== null) labels.push(lm[1].trim());
          blocks.push({
            type: "math_display",
            env,
            numbered,
            label: labels[0] || null,
            labels,
            content: body.trim(),
          });
          i = match.end;
          continue;
        }

        // Four Marginalia callout boxes
        if (BOX_ENVS.has(env)) {
          flush();
          let title = "";
          const opt = readBalanced(body, 0, "[", "]");
          if (opt) {
            title = normalizeInlineTex(opt.content);
            body = body.slice(opt.end);
          }
          blocks.push({
            type: "div",
            attrs: { classes: [env], id: null, title },
            children: parseTexBlocks(body),
            raw: body,
          });
          i = match.end;
          continue;
        }

        // Theorem-like environments
        if (THM_ENVS.has(env)) {
          flush();
          let title = "";
          const opt = readBalanced(body, 0, "[", "]");
          if (opt) {
            title = normalizeInlineTex(opt.content);
            body = body.slice(opt.end);
          }
          const { id, rest } = env === "remark" ? { id: null, rest: body } : extractTopLevelLabel(body);
          blocks.push({
            type: "div",
            attrs: { classes: [env], id, title },
            children: parseTexBlocks(rest),
            raw: rest,
          });
          i = match.end;
          continue;
        }

        // Proof & quote
        if (env === "proof" || env === "quote") {
          flush();
          let title = "";
          if (env === "proof") {
            const opt = readBalanced(body, 0, "[", "]");
            if (opt) {
              title = normalizeInlineTex(opt.content);
              body = body.slice(opt.end);
            }
          }
          blocks.push({
            type: "div",
            attrs: { classes: [env], id: null, title },
            children: parseTexBlocks(body),
            raw: body,
          });
          i = match.end;
          continue;
        }

        // Lists
        if (env === "itemize" || env === "enumerate") {
          flush();
          blocks.push(parseListEnv(body, env === "enumerate"));
          i = match.end;
          continue;
        }

        // Figures (supports \includegraphics, tikzpicture, tikzcd, and circuitikz)
        if (env === "figure" || env === "figure*") {
          flush();
          const { caption, rest: r1 } = extractCaption(body);
          const { id, rest: r2 } = extractLabel(r1);
          const inc = extractIncludeGraphics(r2);
          const tikzMatches = [...r2.matchAll(/\\begin\{(tikzpicture|tikzcd|circuitikz)\}[\s\S]*?\\end\{\1\}/g)];
          const tdplotMatch = r2.match(/\\tdplotsetmaincoords\{[^}]*\}\{[^}]*\}/);
          const attrs = { classes: ["figure"], id, caption };
          const children = [];
          if (inc.src) {
            attrs.src = inc.src;
          } else if (tikzMatches.length > 0) {
            for (const m of tikzMatches) {
              const code =
                m[1] === "tikzpicture" && tdplotMatch
                  ? `${tdplotMatch[0]}\n${m[0]}`
                  : m[0];
              children.push({ type: "tikz_code", content: code });
            }
          }
          blocks.push({ type: "div", attrs, children, raw: body });
          i = match.end;
          continue;
        }

        // Standalone tikzpicture / tikzcd / circuitikz outside figure
        if (env === "tikzpicture" || env === "tikzcd" || env === "circuitikz") {
          flush();
          blocks.push({ type: "tikz_code", content: src.slice(i, match.end) });
          i = match.end;
          continue;
        }

        // Tables
        if (env === "table") {
          flush();
          const { caption, rest: r1 } = extractCaption(body);
          const { id, rest: r2 } = extractLabel(r1);
          const tabIdx = r2.indexOf("\\begin{tabular}");
          const children = [];
          if (tabIdx !== -1) {
            const tabEnd = findMatchingEnvEnd(r2, tabIdx + "\\begin{tabular}".length, "tabular");
            const tbl = parseTabular(tabEnd.content);
            if (tbl) children.push(tbl);
          }
          blocks.push({
            type: "div",
            attrs: { classes: ["table"], id, caption },
            children,
            raw: body,
          });
          i = match.end;
          continue;
        }

        if (env === "tabular") {
          flush();
          const tbl = parseTabular(body);
          if (tbl) blocks.push(tbl);
          i = match.end;
          continue;
        }

        // Code listings: lstlisting & verbatim
        if (env === "lstlisting") {
          flush();
          let codeBody = body;
          const opt = readBalanced(codeBody, 0, "[", "]");
          const opts = opt ? parseListingOptions(opt.content) : { lang: "", caption: "", id: null };
          if (opt) codeBody = codeBody.slice(opt.end);
          blocks.push({
            type: "code",
            lang: opts.lang,
            attrs: { classes: [], id: opts.id, caption: opts.caption },
            content: trimListingBody(codeBody),
          });
          i = match.end;
          continue;
        }

        if (env === "verbatim") {
          flush();
          blocks.push({
            type: "code",
            lang: "",
            attrs: { classes: [], id: null, caption: "" },
            content: trimListingBody(body),
          });
          i = match.end;
          continue;
        }

        // center / minipage / flushright wrappers: flatten children
        if (env === "center" || env === "minipage" || env === "flushright") {
          flush();
          let inner = body;
          if (env === "minipage") {
            const optPos = readBalanced(inner, 0, "[", "]");
            if (optPos) inner = inner.slice(optPos.end);
            const widthGrp = readBalanced(inner, 0, "{", "}");
            if (widthGrp) inner = inner.slice(widthGrp.end);
          }
          blocks.push(...parseTexBlocks(inner));
          i = match.end;
          continue;
        }

        // Unknown environment: recurse lightly
        paraBuf += src.slice(i, match.end);
        i = match.end;
        continue;
      }
    }

    // Inline math $...$ copied verbatim so paragraph splitter doesn't break inside it
    if (src[i] === "$" && isUnescaped(src, i)) {
      let j = i + 1;
      while (j < src.length) {
        if (src[j] === "\\" && j + 1 < src.length) {
          j += 2;
          continue;
        }
        if (src[j] === "$") break;
        j++;
      }
      paraBuf += src.slice(i, Math.min(j + 1, src.length));
      i = j + 1;
      continue;
    }

    paraBuf += src[i];
    i++;
  }

  flush();
  return blocks;
}

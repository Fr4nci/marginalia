import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { tokenizeInline } from "./parser.js";
import { getDivKind } from "./indexer.js";
import { clearStaleCovers, copyCoverToAssets } from "./config.js";

function escapeTexText(str = "") {
  const map = {
    "\\": "\\textbackslash{}",
    "&": "\\&",
    "%": "\\%",
    "$": "\\$",
    "#": "\\#",
    "_": "\\_",
    "{": "\\{",
    "}": "\\}",
    "~": "\\textasciitilde{}",
    "^": "\\textasciicircum{}",
  };
  return String(str).replace(/[\\&%$#_{}~^]/g, (ch) => map[ch]);
}

function renderInlineTex(text, footnotes = {}) {
  const tokens = tokenizeInline(text);
  return tokens.map((tok) => tokenToTex(tok, footnotes)).join("");
}

function tokenToTex(tok, footnotes) {
  switch (tok.type) {
    case "text":
      return escapeTexText(tok.value)
        .replace(/—/g, "---")
        .replace(/–/g, "--")
        .replace(/“/g, "``")
        .replace(/”/g, "''")
        .replace(/‘/g, "`")
        .replace(/’/g, "'");
    case "math":
      return `$${tok.value}$`;
    case "code":
      return `\\texttt{${escapeTexText(tok.value)}}`;
    case "strong":
      return `\\textbf{${tok.children.map((c) => tokenToTex(c, footnotes)).join("")}}`;
    case "em":
      return `\\emph{${tok.children.map((c) => tokenToTex(c, footnotes)).join("")}}`;
    case "defi":
      return `\\defi{${escapeTexText(tok.value)}}`;
    case "circled":
      return `\\circled{${escapeTexText(tok.value)}}`;
    case "br":
      return " \\\\\n";
    case "link":
      return `\\href{${tok.href}}{${tok.children.map((c) => tokenToTex(c, footnotes)).join("")}}`;
    case "cite":
      return `\\cite{${tok.keys.join(",")}}`;
    case "xref":
      if (tok.style === "eqref") return `\\eqref{${tok.target}}`;
      if (tok.style === "autoref") return `\\autoref{${tok.target}}`;
      return `\\ref{${tok.target}}`;
    case "footnote_ref": {
      const body = footnotes[tok.id];
      if (!body) return "";
      return `\\footnote{${renderInlineTex(body, footnotes)}}`;
    }
    case "inline_footnote":
      return `\\footnote{${renderInlineTex(tok.value, footnotes)}}`;
    default:
      return "";
  }
}

function renderBlocksTex(blocks, unit, isPreface = false) {
  const fn = unit.ast.footnotes;
  const out = [];

  for (const node of blocks) {
    if (node.type === "part") continue;

    if (node.type === "heading") {
      const title = renderInlineTex(node.text, fn);
      const label = node.attrs.id ? `\\label{${node.attrs.id}}` : "";
      const starred = node.unnumbered || isPreface ? "*" : "";
      if (node.level === 1) {
        out.push(`\\chapter${starred}{${title}}${label}`);
      } else if (node.level === 2) {
        out.push(`\\section${starred}{${title}}${label}`);
      } else if (node.level === 3) {
        out.push(`\\subsection${starred}{${title}}${label}`);
      } else {
        out.push(`\\subsubsection${starred}{${title}}${label}`);
      }
      continue;
    }

    if (node.type === "paragraph") {
      out.push(renderInlineTex(node.text, fn));
      continue;
    }

    if (node.type === "hr") {
      out.push("\\par\\medskip\\noindent\\textcolor{ruleGray}{\\rule{\\linewidth}{0.4pt}}\\medskip");
      continue;
    }

    if (node.type === "blockquote") {
      out.push(`\\begin{quote}\n${renderBlocksTex(node.children, unit)}\n\\end{quote}`);
      continue;
    }

    if (node.type === "list") {
      const env = node.ordered ? "enumerate" : "itemize";
      const items = node.items
        .map((it) => {
          const head = it.text ? renderInlineTex(it.text, fn) : "";
          const tail = it.children?.length
            ? "\n" + renderBlocksTex(it.children, unit)
            : "";
          return `  \\item ${head}${tail}`;
        })
        .join("\n");
      out.push(`\\begin{${env}}\n${items}\n\\end{${env}}`);
      continue;
    }

    if (node.type === "math_display") {
      if (node.env === "display") {
        out.push(`\\[\n${node.content}\n\\]`);
      } else {
        out.push(`\\begin{${node.env}}\n${node.content}\n\\end{${node.env}}`);
      }
      continue;
    }

    if (node.type === "code") {
      const langMap = {
        python: "Python",
        py: "Python",
        js: "Java",
        javascript: "Java",
        c: "C",
        cpp: "C++",
        "c++": "C++",
        bash: "bash",
        sh: "sh",
      };
      const optParts = [];
      if (langMap[node.lang.toLowerCase()]) {
        optParts.push(`language=${langMap[node.lang.toLowerCase()]}`);
      }
      if (node.attrs.caption) {
        optParts.push(`caption={${renderInlineTex(node.attrs.caption, fn)}}`);
      }
      if (node.attrs.id) {
        optParts.push(`label={${node.attrs.id}}`);
      }
      const opts = optParts.length ? `[${optParts.join(", ")}]` : "";
      out.push(`\\begin{lstlisting}${opts}\n${node.content}\n\\end{lstlisting}`);
      continue;
    }

    if (node.type === "tikz_code") {
      out.push(`\\begin{figure}[H]\n\\centering\n${node.content}\n\\end{figure}`);
      continue;
    }

    if (node.type === "image") {
      const width = parseWidthForTex(node.attrs.width, "0.85\\linewidth");
      const ext = path.extname(node.src).toLowerCase();
      if (ext === ".tikz") {
        out.push(`\\begin{figure}[H]\n\\centering\n\\input{${node.src}}\n\\end{figure}`);
      } else {
        const cap = node.alt ? `\n\\caption{${renderInlineTex(node.alt, fn)}}` : "";
        out.push(`\\begin{figure}[H]\n\\centering\n\\includegraphics[width=${width}]{${node.src}}${cap}\n\\end{figure}`);
      }
      continue;
    }

    if (node.type === "table") {
      out.push(renderTableTex(node, fn));
      continue;
    }

    if (node.type === "div") {
      const kind = getDivKind(node.attrs);
      if (kind?.role === "box") {
        const titleOpt = node.attrs.title ? `[${renderInlineTex(node.attrs.title, fn)}]` : "";
        out.push(`\\begin{${kind.env}}${titleOpt}\n${renderBlocksTex(node.children, unit)}\n\\end{${kind.env}}`);
        continue;
      }

      if (kind?.role === "thm") {
        const numInfo = unit.nodeNumbers.get(node);
        const titleOpt = node.attrs.title ? `[${renderInlineTex(node.attrs.title, fn)}]` : "";
        const lbl = node.attrs.id ? `\\label{${node.attrs.id}}` : "";
        const isExercise = kind.key === "exercise";
        const hasSolution = isExercise && node.children.some((c) => c.type === "div" && getDivKind(c.attrs)?.role === "solution");
        const target = isExercise && numInfo ? `\\hypertarget{ex:${numInfo.anchor}}{}` : "";
        const filteredChildren = isExercise
          ? node.children.filter((c) => !(c.type === "div" && getDivKind(c.attrs)?.role === "solution"))
          : node.children;
        const link = hasSolution && numInfo ? `\n\\marginaliaexerciselink{${numInfo.anchor}}` : "";
        out.push(
          `\\begin{${kind.env}}${titleOpt}${target}${lbl}\n${renderBlocksTex(filteredChildren, unit)}${link}\n\\end{${kind.env}}`
        );
        continue;
      }

      if (kind?.role === "proof") {
        const titleOpt = node.attrs.title ? `[${renderInlineTex(node.attrs.title, fn)}]` : "";
        out.push(`\\begin{proof}${titleOpt}\n${renderBlocksTex(node.children, unit)}\n\\end{proof}`);
        continue;
      }

      if (kind?.role === "solution") {
        // Rendered in the back-of-book Solutions chapter
        continue;
      }

      if (kind?.role === "marginstep") {
        const title = renderInlineTex(node.attrs.title || "Note", fn);
        const body = renderBlocksTex(node.children, unit).replace(/\n\n/g, "\\par ");
        out.push(`\\marginstep{${title}}{${body}}`);
        continue;
      }

      if (kind?.role === "marginfig") {
        const cap = renderInlineTex(node.attrs.caption || "", fn);
        const lbl = node.attrs.id ? `[${node.attrs.id}]` : "";
        const src = node.attrs.src || "";
        const content = src ? includeGraphicOrTikz(src, "\\linewidth") : renderBlocksTex(node.children, unit);
        out.push(`\\marginfig${lbl}{${content}}{${cap}}`);
        continue;
      }

      if (kind?.role === "figure") {
        const cap = node.attrs.caption ? `\n\\caption{${renderInlineTex(node.attrs.caption, fn)}}` : "";
        const lbl = node.attrs.id ? `\n\\label{${node.attrs.id}}` : "";
        const width = parseWidthForTex(node.attrs.width, "0.9\\linewidth");
        const src = node.attrs.src || "";
        const inner = src ? includeGraphicOrTikz(src, width) : renderBlocksTex(node.children, unit);
        out.push(`\\begin{figure}[H]\n\\centering\n${inner}${cap}${lbl}\n\\end{figure}`);
        continue;
      }

      if (kind?.role === "table") {
        const cap = node.attrs.caption ? `\\caption{${renderInlineTex(node.attrs.caption, fn)}}\n` : "";
        const lbl = node.attrs.id ? `\\label{${node.attrs.id}}\n` : "";
        const tbl = node.children.find((c) => c.type === "table");
        if (tbl) {
          out.push(`\\begin{table}[H]\n\\centering\n${cap}${lbl}${renderTableTex(tbl, fn)}\n\\end{table}`);
        }
        continue;
      }

      if (kind?.role === "quote") {
        out.push(`\\begin{quote}\n${renderBlocksTex(node.children, unit)}\n\\end{quote}`);
        continue;
      }

      out.push(renderBlocksTex(node.children, unit));
    }
  }

  return out.filter(Boolean).join("\n\n");
}

function includeGraphicOrTikz(src, width) {
  const ext = path.extname(src).toLowerCase();
  if (ext === ".tikz") {
    return `\\input{${src}}`;
  }
  return `\\includegraphics[width=${width}]{${src}}`;
}

function parseWidthForTex(w, fallback) {
  if (!w) return fallback;
  const pct = String(w).match(/^(\d+(?:\.\d+)?)%$/);
  if (pct) return `${(Number(pct[1]) / 100).toFixed(2)}\\linewidth`;
  return w;
}

function renderTableTex(node, fn) {
  const colSpec = node.align.map((a) => (a === "center" ? "c" : a === "right" ? "r" : "l")).join("");
  const head = node.header.map((c) => `\\textbf{${renderInlineTex(c, fn)}}`).join(" & ") + " \\\\";
  const rows = node.rows
    .map((r) => r.map((c) => renderInlineTex(c, fn)).join(" & ") + " \\\\")
    .join("\n");
  return `\\begin{tabular}{${colSpec}}\n\\toprule\n${head}\n\\midrule\n${rows}\n\\bottomrule\n\\end{tabular}`;
}

export function generateLatexSource(cfg, parsedUnits, index) {
  const authors = cfg.authors.join(", ");
  const authorLines = cfg.authors.map((a) => escapeTexText(a)).join(" \\\\ ");
  const lines = [
    `% Auto-generated by marginalia engine — edit chapters/*.md & book.yml`,
    `\\documentclass{marginalia}`,
    `\\input{letterfonts}`,
    `\\input{macros}`,
    ``,
    `\\title{${escapeTexText(cfg.title)}}`,
    `\\author{${escapeTexText(authors)}}`,
    `\\bookauthorline{${authorLines}}`,
    `\\booksubtitle{${escapeTexText(cfg.subtitle)}}`,
    `\\bookinstitution{${escapeTexText(cfg.institution)}}`,
    `\\bookyear{${escapeTexText(cfg.year)}}`,
    cfg.cover ? `\\bookcoverimage{${cfg.cover}}` : "",
    cfg.dedication
      ? `\\bookdedication{${cfg.dedication
          .split("\n")
          .map((line) => escapeTexText(line.trim()))
          .join(" \\\\ ")}}`
      : "",
    `\\date{${escapeTexText(cfg.date)}}`,
    `\\hypersetup{pdftitle={${escapeTexText(cfg.title)}}, pdfauthor={${escapeTexText(authors)}}}`,
    ``,
    `\\begin{document}`,
    `\\makemarginaliatitle`,
    ``,
  ];

  // Preface
  for (const unit of parsedUnits.filter((u) => u.kind === "preface")) {
    lines.push(renderBlocksTex(unit.ast.blocks, unit, true));
    lines.push("\\tableofcontents");
    lines.push("");
  }

  // Chapters
  let lastPartKey = null;
  for (const unit of parsedUnits.filter((u) => u.kind === "chapter")) {
    if (unit.partInfo && unit.partInfo.key !== lastPartKey) {
      lastPartKey = unit.partInfo.key;
      const star = unit.partInfo.unnumbered ? "*" : "";
      const lbl = unit.partInfo.id ? `\\label{${unit.partInfo.id}}` : "";
      lines.push(`\\part${star}{${escapeTexText(unit.partInfo.title)}}${lbl}`);
      lines.push("");
    }
    lines.push(`% ─── Chapter ${unit.chapterNumber}: ${unit.slug} ───`);
    lines.push(renderBlocksTex(unit.ast.blocks, unit, false));
    lines.push("");
  }

  // Appendices
  const appendices = parsedUnits.filter((u) => u.kind === "appendix");
  if (appendices.length > 0) {
    lines.push(`\\begin{appendices}`);
    for (const unit of appendices) {
      lines.push(`% ─── Appendix ${unit.chapterNumber}: ${unit.slug} ───`);
      lines.push(renderBlocksTex(unit.ast.blocks, unit, false));
      lines.push("");
    }
    lines.push(`\\end{appendices}`);
    lines.push("");
  }

  // Solutions to Exercises
  if (index.solutions.length > 0) {
    lines.push(`\\chapter*{Solutions to Exercises}`);
    lines.push(`\\markboth{Solutions to Exercises}{Solutions to Exercises}`);
    lines.push(`\\addcontentsline{toc}{chapter}{Solutions to Exercises}`);
    for (const sol of index.solutions) {
      const dummyUnit = parsedUnits.find((u) => u.slug === sol.chapterSlug);
      lines.push(
        `\\marginaliasolutionentry{${sol.exerciseId}}{${sol.number}}{${escapeTexText(sol.chapterTitle)}}`
      );
      lines.push(renderBlocksTex(sol.children, dummyUnit, false));
      lines.push("");
    }
  }

  // Bibliography
  if (cfg.bibliography && index.citationsOrder.length > 0) {
    const bibStyle = cfg.cite_style === "alphabetic" ? "alpha" : "unsrt";
    const bibBase = cfg.bibliography.replace(/\.bib$/i, "");
    lines.push(`\\bibliographystyle{${bibStyle}}`);
    lines.push(`\\bibliography{${bibBase}}`);
    lines.push("");
  }

  lines.push(`\\end{document}`);
  return lines.join("\n");
}

export function buildPdf(cfg, parsedUnits, index) {
  const rootDir = cfg.rootDir;
  const sourceDir = cfg.sourceDir || rootDir;
  const buildDir = path.join(rootDir, "build");
  const pdfOutDir = path.join(rootDir, "dist", "pdf");
  const assetsDir = path.join(rootDir, "dist", "assets");
  fs.mkdirSync(buildDir, { recursive: true });
  fs.mkdirSync(pdfOutDir, { recursive: true });
  fs.mkdirSync(assetsDir, { recursive: true });

  const destPdf = path.join(pdfOutDir, `${cfg.slug}.pdf`);

  // Option A: reuse an already-compiled PDF (existing LaTeX project)
  if (cfg.prebuilt_pdf) {
    const srcPdf = path.resolve(sourceDir, cfg.prebuilt_pdf);
    fs.copyFileSync(srcPdf, destPdf);
    fs.copyFileSync(srcPdf, path.join(assetsDir, `${cfg.slug}.pdf`));
    console.log(`[pdf] Using prebuilt PDF -> ${destPdf}`);
    if (!copyCoverToAssets(cfg, assetsDir)) {
      clearStaleCovers(assetsDir);
      const coverOut = path.join(assetsDir, "cover");
      execFileSync(
        "pdftocairo",
        ["-png", "-singlefile", "-f", "1", "-l", "1", "-scale-to", "900", destPdf, coverOut],
        { stdio: "pipe" }
      );
      console.log(`[pdf] Web cover -> ${coverOut}.png`);
    }
    return destPdf;
  }

  // Option B: compile an existing main.tex directly (latex_main)
  const latexDir = path.join(rootDir, "latex");
  const texInputs = `${latexDir}//:${sourceDir}//:${rootDir}//:`;
  const bibInputs = `${sourceDir}//:${rootDir}//:`;
  const engine = cfg.pdf_engine === "lualatex" ? "lualatex" : "pdflatex";
  const env = { ...process.env, TEXINPUTS: texInputs, BIBINPUTS: bibInputs };

  let compileCwd = buildDir;
  let texName = `${cfg.slug}.tex`;
  let jobName = cfg.slug;

  if (cfg.latex_main) {
    const absMain = path.resolve(sourceDir, cfg.latex_main);
    compileCwd = path.dirname(absMain);
    texName = path.basename(absMain);
    jobName = path.basename(absMain, path.extname(absMain));
    console.log(`[pdf] Compiling existing LaTeX entry: ${absMain}`);
  } else {
    const texSource = generateLatexSource(cfg, parsedUnits, index);
    const texPath = path.join(buildDir, texName);
    fs.writeFileSync(texPath, texSource, "utf8");
  }

  const runTex = () => {
    const args = ["-interaction=nonstopmode", "-halt-on-error"];
    if (cfg.latex_main) args.push(`-output-directory=${buildDir}`);
    args.push(texName);
    execFileSync(engine, args, {
      cwd: compileCwd,
      env,
      stdio: "pipe",
    });
  };

  try {
    console.log(`[pdf] Pass 1 (${engine})...`);
    runTex();
    if (cfg.bibliography && index.citationsOrder.length > 0) {
      console.log("[pdf] Running bibtex...");
      execFileSync("bibtex", [jobName], { cwd: buildDir, env, stdio: "pipe" });
    }
    console.log(`[pdf] Pass 2 (${engine})...`);
    runTex();
    console.log(`[pdf] Pass 3 (${engine})...`);
    runTex();
  } catch (err) {
    const logPath = path.join(buildDir, `${jobName}.log`);
    const tail = fs.existsSync(logPath)
      ? fs.readFileSync(logPath, "utf8").split("\n").slice(-45).join("\n")
      : err.message;
    throw new Error(`LaTeX compilation failed:\n${tail}`);
  }

  const builtPdf = path.join(buildDir, `${jobName}.pdf`);
  fs.copyFileSync(builtPdf, destPdf);
  fs.copyFileSync(builtPdf, path.join(assetsDir, `${cfg.slug}.pdf`));
  console.log(`[pdf] Output -> ${destPdf}`);

  // For existing latex_main projects, prefer explicit cfg.cover if provided
  if (cfg.latex_main && copyCoverToAssets(cfg, assetsDir)) {
    return destPdf;
  }

  // Render page 1 of PDF as cover.png for web landing page
  clearStaleCovers(assetsDir);
  const coverOut = path.join(assetsDir, "cover");
  execFileSync(
    "pdftocairo",
    ["-png", "-singlefile", "-f", "1", "-l", "1", "-scale-to", "900", destPdf, coverOut],
    { stdio: "pipe" }
  );
  console.log(`[pdf] Web cover -> ${coverOut}.png`);

  return destPdf;
}

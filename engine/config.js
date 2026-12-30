import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";

export function loadBookConfig(rootDir) {
  const cfgPath = path.join(rootDir, "book.yml");
  if (!fs.existsSync(cfgPath)) {
    throw new Error(`Missing book.yml in ${rootDir}`);
  }
  const raw = fs.readFileSync(cfgPath, "utf8");
  const parsed = yaml.load(raw) || {};

  const slug = parsed.slug || path.basename(rootDir);
  const latexDir = parsed.latex_dir
    ? path.resolve(rootDir, parsed.latex_dir)
    : rootDir;
  const sourceDir = latexDir;

  const validDisplays = ["card", "row", "hidden"];
  const rawDisplay = String(parsed.notes_display || "card").toLowerCase();
  const notesDisplay = validDisplays.includes(rawDisplay) ? rawDisplay : "card";
  const showInNotes = parsed.show_in_notes !== false && notesDisplay !== "hidden";

  const { chapters: flatChapters, chapterParts: parsedParts } = normalizeChaptersConfig(parsed.chapters);

  const cfg = {
    slug,
    title: parsed.title || "Untitled Book",
    subtitle: parsed.subtitle || "",
    authors: Array.isArray(parsed.authors)
      ? parsed.authors
      : parsed.author
        ? [parsed.author]
        : [],
    institution: parsed.institution || "",
    year: parsed.year || "",
    date: parsed.date ? String(parsed.date) : new Date().toISOString().slice(0, 10),
    course: parsed.course || "",
    excerpt: parsed.excerpt || parsed.subtitle || "",
    tags: Array.isArray(parsed.tags) ? parsed.tags : [],
    lang: parsed.lang || "en",
    cover: parsed.cover || "",
    dedication: Array.isArray(parsed.dedication)
      ? parsed.dedication.map((l) => String(l).trim()).filter(Boolean).join("\n")
      : parsed.dedication
        ? String(parsed.dedication)
            .replace(/\r\n/g, "\n")
            .split("\n")
            .map((l) => l.trim())
            .join("\n")
            .trim()
        : "",
    bibliography: parsed.bibliography || "",
    cite_style: parsed.cite_style || "numeric", // "numeric" | "alphabetic"
    pdf_engine: parsed.pdf_engine || "pdflatex", // "pdflatex" | "lualatex"
    tikz_preamble: parsed.tikz_preamble ? String(parsed.tikz_preamble) : "",
    default_web_theme: parsed.default_web_theme || "dark", // "dark" | "light"
    show_in_notes: showInNotes,
    notes_display: showInNotes ? notesDisplay : "hidden",
    site_route: String(parsed.site_route || "notes").replace(/^\/+|\/+$/g, "") || "notes",
    repo_url: parsed.repo_url ? String(parsed.repo_url).trim() : "",
    repo_label: parsed.repo_label ? String(parsed.repo_label).trim() : "Repository",
    frontpage_intro: parsed.frontpage_intro ? String(parsed.frontpage_intro) : "",
    frontpage_intro_title: parsed.frontpage_intro_title
      ? String(parsed.frontpage_intro_title).trim()
      : String(parsed.lang || "en").toLowerCase().startsWith("it")
        ? "Introduzione"
        : "Introduction",
    latex_dir: parsed.latex_dir || "",
    latex_main: parsed.latex_main || "",
    prebuilt_pdf: parsed.prebuilt_pdf || "",
    preface: parsed.preface || "",
    chapters: flatChapters,
    chapterParts: parsedParts,
    appendices: Array.isArray(parsed.appendices) ? parsed.appendices : [],
    rootDir,
    sourceDir,
  };

  // Auto-discover chapters & appendices from latex_main if chapters list is omitted
  if (cfg.latex_main && cfg.chapters.length === 0) {
    const absMain = path.resolve(cfg.sourceDir, cfg.latex_main);
    if (fs.existsSync(absMain)) {
      const discovered = discoverChaptersFromMainTex(absMain, cfg.sourceDir);
      cfg.chapters = discovered.chapters;
      cfg.chapterParts = discovered.chapterParts;
      if (cfg.appendices.length === 0) {
        cfg.appendices = discovered.appendices;
      }
      const partCount = new Set(Object.values(cfg.chapterParts).map((p) => p.key)).size;
      const partMsg = partCount > 0 ? `, ${partCount} part(s)` : "";
      console.log(
        `[config] Auto-discovered ${cfg.chapters.length} chapter(s)${partMsg} and ${cfg.appendices.length} appendix(es) from ${cfg.latex_main}`
      );
    }
  }

  // Validate declared source files exist (resolved against sourceDir)
  const toCheck = [
    ...(cfg.preface ? [cfg.preface] : []),
    ...cfg.chapters,
    ...cfg.appendices,
  ];
  for (const rel of toCheck) {
    const abs = path.resolve(cfg.sourceDir, rel);
    if (!fs.existsSync(abs)) {
      throw new Error(`Source file declared in book.yml not found: ${rel} (looked in ${cfg.sourceDir})`);
    }
  }
  if (cfg.prebuilt_pdf) {
    const absPdf = path.resolve(cfg.sourceDir, cfg.prebuilt_pdf);
    if (!fs.existsSync(absPdf)) {
      throw new Error(`prebuilt_pdf declared in book.yml not found: ${absPdf}`);
    }
  }
  if (cfg.latex_main) {
    const absMain = path.resolve(cfg.sourceDir, cfg.latex_main);
    if (!fs.existsSync(absMain)) {
      throw new Error(`latex_main declared in book.yml not found: ${absMain}`);
    }
  }
  return cfg;
}

function normalizeChaptersConfig(rawChapters) {
  const chapters = [];
  const chapterParts = {};
  if (!Array.isArray(rawChapters)) return { chapters, chapterParts };

  let partKeyCounter = 0;
  for (const entry of rawChapters) {
    if (typeof entry === "string") {
      chapters.push(entry);
    } else if (entry && typeof entry === "object" && entry.part) {
      partKeyCounter++;
      const partInfo = {
        key: `part-${partKeyCounter}`,
        title: String(entry.part),
        id: entry.id ? String(entry.id) : null,
        unnumbered: Boolean(entry.unnumbered),
      };
      const sub = Array.isArray(entry.chapters) ? entry.chapters : [];
      for (const rel of sub) {
        if (typeof rel === "string") {
          chapters.push(rel);
          chapterParts[rel] = partInfo;
        }
      }
    }
  }
  return { chapters, chapterParts };
}

function readBalancedArg(str, pos, openChar, closeChar) {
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

export function discoverChaptersFromMainTex(absMainPath, sourceDir) {
  const raw = fs.readFileSync(absMainPath, "utf8");
  const stripped = raw
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => {
      let i = 0;
      while (i < line.length) {
        if (line[i] === "\\" && i + 1 < line.length) {
          i += 2;
          continue;
        }
        if (line[i] === "%") return line.slice(0, i);
        i++;
      }
      return line;
    })
    .join("\n");

  const docStart = stripped.indexOf("\\begin{document}");
  const docEnd = stripped.indexOf("\\end{document}");
  const body =
    docStart !== -1
      ? stripped.slice(docStart + "\\begin{document}".length, docEnd !== -1 ? docEnd : undefined)
      : stripped;

  const chapters = [];
  const appendices = [];
  const chapterParts = {};
  let inAppendix = false;
  let currentPart = null;
  let partKeyCounter = 0;

  const tokenRe = /\\(include|input)\{([^}]+)\}|\\part(\*?)\s*(?=\[|\{)|\\appendix\b|\\begin\{appendices\}/g;
  let m;
  while ((m = tokenRe.exec(body)) !== null) {
    if (m[0].startsWith("\\part")) {
      const unnumbered = m[3] === "*";
      let pos = tokenRe.lastIndex;
      const opt = readBalancedArg(body, pos, "[", "]");
      if (opt) pos = opt.end;
      const titleGrp = readBalancedArg(body, pos, "{", "}");
      if (titleGrp) {
        let title = titleGrp.content;
        let id = null;
        const lblInTitle = title.match(/\\label\{([^}]+)\}/);
        if (lblInTitle) {
          id = lblInTitle[1].trim();
          title = title.replace(lblInTitle[0], "");
        }
        title = title.replace(/\\(?:this)?pagestyle\s*\{[^}]*\}/g, "");
        pos = titleGrp.end;
        const trail = body.slice(pos).match(/^\s*\\label\{([^}]+)\}/);
        if (trail) {
          if (!id) id = trail[1].trim();
          pos += trail[0].length;
        }
        partKeyCounter++;
        currentPart = {
          key: `part-${partKeyCounter}`,
          title: title.trim(),
          id,
          unnumbered,
        };
        tokenRe.lastIndex = pos;
      }
      continue;
    }
    if (!m[1]) {
      inAppendix = true;
      currentPart = null;
      continue;
    }
    let rel = m[2].trim();
    if (/^preamble\//i.test(rel)) continue;
    if (!path.extname(rel)) rel += ".tex";
    const abs = path.resolve(sourceDir, rel);
    if (!fs.existsSync(abs)) {
      console.warn(`[config] Skipping missing include from ${path.basename(absMainPath)}: ${rel}`);
      continue;
    }
    if (inAppendix) {
      if (!appendices.includes(rel)) appendices.push(rel);
    } else {
      if (!chapters.includes(rel)) {
        chapters.push(rel);
        if (currentPart) chapterParts[rel] = currentPart;
      }
    }
  }

  return { chapters, appendices, chapterParts };
}

export function resolveCoverPath(cfg) {
  if (!cfg.cover) return null;
  const candidates = [
    path.resolve(cfg.sourceDir || cfg.rootDir, cfg.cover),
    path.resolve(cfg.rootDir, cfg.cover),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  }
  console.warn(`[cover] Warning: cover image not found: ${cfg.cover}`);
  return null;
}

export function copyCoverToAssets(cfg, assetsDir) {
  const srcCover = resolveCoverPath(cfg);
  if (!srcCover) return null;
  clearStaleCovers(assetsDir);
  const ext = path.extname(srcCover).toLowerCase() || ".png";
  const destName = `cover${ext}`;
  fs.copyFileSync(srcCover, path.join(assetsDir, destName));
  console.log(`[cover] Using cover image -> ${destName} (from ${srcCover})`);
  return destName;
}

export function clearStaleCovers(assetsDir) {
  if (!fs.existsSync(assetsDir)) return;
  for (const name of fs.readdirSync(assetsDir)) {
    if (/^cover\.(png|jpe?g|webp|svg)$/i.test(name)) {
      fs.rmSync(path.join(assetsDir, name), { force: true });
    }
  }
}

export function findCoverInAssets(assetsDir) {
  if (!fs.existsSync(assetsDir)) return null;
  const match = fs
    .readdirSync(assetsDir)
    .find((name) => /^cover\.(png|jpe?g|webp|svg)$/i.test(name));
  return match || null;
}

export function fileToSlug(relPath) {
  return path.basename(relPath, path.extname(relPath));
}

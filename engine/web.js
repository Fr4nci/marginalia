import fs from "node:fs";
import path from "node:path";
import { formatBibEntryHtml } from "./bibtex.js";
import { renderChapterHtml } from "./html.js";
import { copyCoverToAssets, findCoverInAssets } from "./config.js";

function escapeHtml(s = "") {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

function buildReferencesHtml(bibEntries, bibLabels, citationsOrder) {
  const keys = citationsOrder.filter((k) => bibEntries[k]);
  if (keys.length === 0) return "";
  const items = keys
    .map((key) => {
      const label = bibLabels[key] || "?";
      const formatted = formatBibEntryHtml(bibEntries[key]);
      return (
        `<li id="ref-${escapeHtml(key)}" class="mg-ref-item">` +
          `<span class="mg-ref-label">[${escapeHtml(label)}]</span>` +
          `<span class="mg-ref-body">${formatted}</span>` +
        `</li>`
      );
    })
    .join("\n");
  return `<ol class="mg-references">${items}</ol>`;
}

export function buildWebOutputs(cfg, parsedUnits, index, bibEntries, bibLabels, figMap, frontpageIntroUnit = null) {
  const rootDir = cfg.rootDir;
  const route = String(cfg.site_route || "notes").replace(/^\/+|\/+$/g, "") || "notes";
  const assetsDir = path.join(rootDir, "dist", "assets");
  const webDir = path.join(rootDir, "dist", "web");
  const bundleDir = path.join(rootDir, "dist", "bundle");

  fs.rmSync(webDir, { recursive: true, force: true });
  fs.rmSync(bundleDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(webDir, "assets", "figures"), { recursive: true });
  fs.mkdirSync(path.join(webDir, "assets", "katex"), { recursive: true });
  fs.mkdirSync(path.join(bundleDir, "chapters"), { recursive: true });
  fs.mkdirSync(path.join(bundleDir, "assets", "figures"), { recursive: true });

  // Copy shared assets (PDF, cover.<ext>, figures) into both web & site bundles
  const pdfName = `${cfg.slug}.pdf`;
  const hasPdf = fs.existsSync(path.join(assetsDir, pdfName));
  let coverFile = null;
  if (cfg.prebuilt_pdf || cfg.latex_main) {
    coverFile = copyCoverToAssets(cfg, assetsDir) || findCoverInAssets(assetsDir);
  } else {
    coverFile = findCoverInAssets(assetsDir) || copyCoverToAssets(cfg, assetsDir);
  }
  const hasCover = Boolean(coverFile);
  if (hasPdf) {
    fs.copyFileSync(path.join(assetsDir, pdfName), path.join(webDir, pdfName));
    fs.copyFileSync(path.join(assetsDir, pdfName), path.join(bundleDir, "assets", pdfName));
  }
  if (hasCover) {
    fs.copyFileSync(path.join(assetsDir, coverFile), path.join(webDir, "assets", coverFile));
    fs.copyFileSync(path.join(assetsDir, coverFile), path.join(bundleDir, "assets", coverFile));
  }
  const figSrcDir = path.join(assetsDir, "figures");
  if (fs.existsSync(figSrcDir)) {
    copyDir(figSrcDir, path.join(webDir, "assets", "figures"));
    copyDir(figSrcDir, path.join(bundleDir, "assets", "figures"));
  }

  // Copy KaTeX CSS & fonts for 100% offline standalone dist/web/
  const katexDist = path.join(rootDir, "node_modules", "katex", "dist");
  fs.copyFileSync(path.join(katexDist, "katex.min.css"), path.join(webDir, "assets", "katex", "katex.min.css"));
  copyDir(path.join(katexDist, "fonts"), path.join(webDir, "assets", "katex", "fonts"));

  // Copy standalone stylesheet
  fs.copyFileSync(path.join(rootDir, "styles", "marginalia.css"), path.join(webDir, "assets", "marginalia.css"));

  const hasRefs = index.citationsOrder.some((k) => bibEntries[k]);
  const prefaceUnit = parsedUnits.find((u) => u.kind === "preface");
  const readingUnits = parsedUnits.filter((u) => u.kind !== "preface");

  // ── 1) FRAMEWORK-AGNOSTIC SITE BUNDLE (dist/bundle/) ───────────────────
  const nextChapters = [];
  let nextPrefaceHtml = "";
  let nextFrontpageIntroHtml = "";
  const nextBase = `{{BASE_PATH}}/${route}/${cfg.slug}`;

  if (prefaceUnit) {
    nextPrefaceHtml = renderChapterHtml(prefaceUnit, {
      index,
      bibLabels,
      figMap,
      assetPrefix: nextBase,
      linkBuilder: (chSlug, anchor) => `/${route}/${cfg.slug}/${chSlug}/#${anchor}`,
      refHrefBuilder: (key) => `/${route}/${cfg.slug}/references/#ref-${key}`,
      lang: cfg.lang,
    });
  }
  if (frontpageIntroUnit) {
    nextFrontpageIntroHtml = renderChapterHtml(frontpageIntroUnit, {
      index,
      bibLabels,
      figMap,
      assetPrefix: nextBase,
      linkBuilder: (chSlug, anchor) => `/${route}/${cfg.slug}/${chSlug}/#${anchor}`,
      refHrefBuilder: (key) => `/${route}/${cfg.slug}/references/#ref-${key}`,
      lang: cfg.lang,
    });
  }

  for (const unit of readingUnits) {
    const html = renderChapterHtml(unit, {
      index,
      bibLabels,
      figMap,
      assetPrefix: nextBase,
      linkBuilder: (chSlug, anchor) => `/${route}/${cfg.slug}/${chSlug}/#${anchor}`,
      refHrefBuilder: (key) => `/${route}/${cfg.slug}/references/#ref-${key}`,
      lang: cfg.lang,
    });
    fs.writeFileSync(path.join(bundleDir, "chapters", `${unit.slug}.html`), html, "utf8");
    const meta = index.chaptersMeta.find((m) => m.slug === unit.slug);
    nextChapters.push({
      slug: unit.slug,
      kind: unit.kind,
      number: unit.chapterNumber,
      title: unit.title,
      part: meta?.part || null,
      headings: meta?.headings || [],
    });
  }

  if (hasRefs) {
    const refsHtml = buildReferencesHtml(bibEntries, bibLabels, index.citationsOrder);
    fs.writeFileSync(path.join(bundleDir, "chapters", "references.html"), refsHtml, "utf8");
    nextChapters.push({
      slug: "references",
      kind: "references",
      number: null,
      title: "References",
      headings: [],
    });
  }

  const bookJson = {
    slug: cfg.slug,
    title: cfg.title,
    subtitle: cfg.subtitle,
    authors: cfg.authors,
    institution: cfg.institution,
    year: cfg.year,
    date: cfg.date,
    course: cfg.course,
    excerpt: cfg.excerpt,
    tags: cfg.tags,
    lang: cfg.lang,
    dedication: cfg.dedication,
    defaultWebTheme: cfg.default_web_theme,
    showInNotes: cfg.show_in_notes,
    notesDisplay: cfg.notes_display,
    siteRoute: route,
    repoUrl: cfg.repo_url || null,
    repoLabel: cfg.repo_label || "Repository",
    frontpageIntroTitle: cfg.frontpage_intro_title || (String(cfg.lang).toLowerCase().startsWith("it") ? "Introduzione" : "Introduction"),
    frontpageIntroHtml: nextFrontpageIntroHtml || nextPrefaceHtml,
    pdfFile: hasPdf ? pdfName : null,
    coverFile,
    prefaceHtml: nextPrefaceHtml,
    chapters: nextChapters,
  };
  fs.writeFileSync(path.join(bundleDir, "book.json"), JSON.stringify(bookJson, null, 2), "utf8");
  console.log(`[web] Site bundle -> ${bundleDir}`);

  // ── 2) STANDALONE WEB SITE (dist/web/) ───────────────────────────────
  const navEntries = [
    ...readingUnits.map((u) => {
      const meta = index.chaptersMeta.find((m) => m.slug === u.slug);
      return {
        slug: u.slug,
        kind: u.kind,
        number: u.chapterNumber,
        title: u.title,
        part: meta?.part || null,
        href: `${u.slug}.html`,
      };
    }),
    ...(hasRefs
      ? [{ slug: "references", kind: "references", number: null, title: "References", part: null, href: "references.html" }]
      : []),
  ];

  const introSourceUnit = frontpageIntroUnit || prefaceUnit;
  const standaloneIntroHtml = introSourceUnit
    ? renderChapterHtml(introSourceUnit, {
        index,
        bibLabels,
        figMap,
        assetPrefix: "assets",
        linkBuilder: (chSlug, anchor) => `${chSlug}.html#${anchor}`,
        refHrefBuilder: (key) => `references.html#ref-${key}`,
        lang: cfg.lang,
      })
    : "";

  // Cover / index.html
  const indexBody = renderStandaloneCover(cfg, hasPdf ? pdfName : null, coverFile, standaloneIntroHtml, navEntries);
  fs.writeFileSync(
    path.join(webDir, "index.html"),
    wrapStandaloneHtml(cfg, cfg.title, indexBody, navEntries, "index", []),
    "utf8"
  );

  // Chapters & Appendices
  for (let i = 0; i < readingUnits.length; i++) {
    const unit = readingUnits[i];
    const meta = index.chaptersMeta.find((m) => m.slug === unit.slug);
    const html = renderChapterHtml(unit, {
      index,
      bibLabels,
      figMap,
      assetPrefix: "assets",
      linkBuilder: (chSlug, anchor) => `${chSlug}.html#${anchor}`,
      refHrefBuilder: (key) => `references.html#ref-${key}`,
      lang: cfg.lang,
    });
    const prev = i > 0 ? navEntries[i - 1] : null;
    const next = i + 1 < navEntries.length ? navEntries[i + 1] : null;
    const isIt = String(cfg.lang || "en").toLowerCase().startsWith("it");
    const partWord = isIt ? "Parte" : "Part";
    const partBanner = meta?.part
      ? `<span class="mg-chapter-part">${partWord}${meta.part.number ? ` ${escapeHtml(meta.part.number)}` : ""} · ${escapeHtml(meta.part.title)}</span>`
      : "";
    const kickerText =
      unit.kind === "appendix"
        ? isIt ? "Appendice" : "Appendix"
        : unit.kind === "references"
          ? isIt ? "Bibliografia" : "Bibliography"
          : null;
    const prefix = kickerText
      ? `<span class="mg-chapter-kicker">${kickerText}</span>`
      : "";
    const chapterBody =
      `<header class="mg-chapter-header"><div>${partBanner}${prefix}<h1>${escapeHtml(unit.title)}</h1></div>${unit.chapterNumber ? `<span class="mg-chapter-big-num">${escapeHtml(unit.chapterNumber)}</span>` : ""}</header>\n` +
      `<div class="mg-prose">${html}</div>\n` +
      renderPrevNext(prev, next);

    fs.writeFileSync(
      path.join(webDir, `${unit.slug}.html`),
      wrapStandaloneHtml(cfg, `${unit.title} — ${cfg.title}`, chapterBody, navEntries, unit.slug, meta?.headings || []),
      "utf8"
    );
  }

  // References
  if (hasRefs) {
    const isIt = String(cfg.lang || "en").toLowerCase().startsWith("it");
    const refsHtml = buildReferencesHtml(bibEntries, bibLabels, index.citationsOrder);
    const prev = readingUnits.length > 0 ? navEntries[readingUnits.length - 1] : null;
    const body =
      `<header class="mg-chapter-header"><div><span class="mg-chapter-kicker">${isIt ? "Bibliografia" : "Bibliography"}</span><h1>References</h1></div></header>\n` +
      `<div class="mg-prose">${refsHtml}</div>\n` +
      renderPrevNext(prev, null);
    fs.writeFileSync(
      path.join(webDir, "references.html"),
      wrapStandaloneHtml(cfg, `References — ${cfg.title}`, body, navEntries, "references", []),
      "utf8"
    );
  }
  console.log(`[web] Standalone site -> ${webDir}`);
}

function renderStandaloneCover(cfg, pdfName, coverFile, prefaceHtml, navEntries) {
  const firstHref = navEntries[0]?.href || "#";
  const coverImg = coverFile
    ? `<div class="mg-cover-art"><img src="assets/${escapeHtml(coverFile)}" alt="${escapeHtml(cfg.title)} cover" /></div>`
    : "";
  const tagsHtml = cfg.tags?.length
    ? `<div class="mg-tags">${cfg.tags.map((t) => `<span class="mg-tag">${escapeHtml(t)}</span>`).join("")}</div>`
    : "";
  const actions = [
    `<a class="mg-btn mg-btn--primary" href="${escapeHtml(firstHref)}">Start reading →</a>`,
    pdfName ? `<a class="mg-btn" href="${escapeHtml(pdfName)}" download>Download PDF</a>` : "",
    cfg.repo_url
      ? `<a class="mg-btn mg-btn--ghost" href="${escapeHtml(cfg.repo_url)}" target="_blank" rel="noopener">${escapeHtml(cfg.repo_label || "Repository")} ↗</a>`
      : "",
  ].filter(Boolean).join("\n");
  const introTitle = cfg.frontpage_intro_title || (String(cfg.lang || "en").toLowerCase().startsWith("it") ? "Introduzione" : "Introduction");
  const partWord = String(cfg.lang || "en").toLowerCase().startsWith("it") ? "Parte" : "Part";
  let lastTocPartKey = null;
  const toc = navEntries
    .map((ch) => {
      let partRow = "";
      if (ch.part && ch.part.key !== lastTocPartKey) {
        lastTocPartKey = ch.part.key;
        const pLabel = ch.part.number ? `${partWord} ${ch.part.number} · ` : "";
        partRow = `<li class="mg-toc-part">${escapeHtml(pLabel + ch.part.title)}</li>\n`;
      } else if (!ch.part && ch.kind !== "chapter") {
        lastTocPartKey = null;
      }
      return `${partRow}<li><a href="${escapeHtml(ch.href)}"><span class="mg-toc-num">${escapeHtml(ch.number || "•")}</span><span>${escapeHtml(ch.title)}</span></a></li>`;
    })
    .join("\n");

  return `
  <section class="mg-cover">
    <div class="mg-cover-text">
      <p class="mg-eyebrow">${escapeHtml(cfg.institution || "Lecture Notes")}${cfg.year ? ` · ${escapeHtml(cfg.year)}` : ""}</p>
      <h1 class="mg-cover-title">${escapeHtml(cfg.title)}</h1>
      ${cfg.subtitle ? `<p class="mg-cover-subtitle">${escapeHtml(cfg.subtitle)}</p>` : ""}
      ${cfg.authors.length ? `<p class="mg-cover-authors">${escapeHtml(cfg.authors.join(" · "))}</p>` : ""}
      ${tagsHtml}
      <div class="mg-cover-actions">${actions}</div>
    </div>
    ${coverImg}
  </section>
  ${cfg.dedication ? `<blockquote class="mg-dedication">${escapeHtml(cfg.dedication)}</blockquote>` : ""}
  ${prefaceHtml ? `<section class="mg-preface"><h2>${escapeHtml(introTitle)}</h2><div class="mg-prose">${prefaceHtml}</div></section>` : ""}
  <section class="mg-cover-toc"><h2>Contents</h2><ol>${toc}</ol></section>`;
}

function renderPrevNext(prev, next) {
  return `<nav class="mg-pager" aria-label="Chapter navigation">
    ${prev ? `<a class="mg-pager-link" href="${escapeHtml(prev.href)}"><span class="mg-pager-dir">← Previous</span><span>${escapeHtml(prev.title)}</span></a>` : `<span></span>`}
    ${next ? `<a class="mg-pager-link mg-pager-link--next" href="${escapeHtml(next.href)}"><span class="mg-pager-dir">Next →</span><span>${escapeHtml(next.title)}</span></a>` : `<span></span>`}
  </nav>`;
}

function wrapStandaloneHtml(cfg, pageTitle, bodyHtml, navEntries, activeSlug, headings) {
  const defaultTheme = cfg.default_web_theme === "light" ? "light" : "dark";
  const isIt = String(cfg.lang || "en").toLowerCase().startsWith("it");
  const partWord = isIt ? "Parte" : "Part";
  const tocOpenLabel = isIt ? "Capitoli" : "Chapters";
  const tocCloseLabel = isIt ? "Chiudi" : "Hide TOC";
  let lastSidePartKey = null;
  const sidebarList = navEntries
    .map((ch) => {
      let partDivider = "";
      if (ch.part && ch.part.key !== lastSidePartKey) {
        lastSidePartKey = ch.part.key;
        const pLabel = ch.part.number ? `${partWord} ${ch.part.number} · ` : "";
        partDivider = `<li class="mg-part-divider">${escapeHtml(pLabel + ch.part.title)}</li>\n`;
      } else if (!ch.part && ch.kind !== "chapter") {
        lastSidePartKey = null;
      }
      const active = ch.slug === activeSlug;
      const sub =
        active && headings.length > 0
          ? `<ul class="mg-sec-list">${headings
              .map(
                (h) =>
                  `<li class="mg-sec-item mg-sec-item--h${h.level}"><a href="#${escapeHtml(h.id)}">${h.number ? `<span class="mg-sec-badge">${escapeHtml(h.number)}</span>` : ""}${escapeHtml(h.text)}</a></li>`
              )
              .join("")}</ul>`
          : "";
      return `${partDivider}<li class="${active ? "mg-ch-item is-active" : "mg-ch-item"}">
        <a href="${escapeHtml(ch.href)}"><span class="mg-ch-num">${escapeHtml(ch.number || "—")}</span><span>${escapeHtml(ch.title)}</span></a>
        ${sub}
      </li>`;
    })
    .join("\n");

  return `<!doctype html>
<html lang="${escapeHtml(cfg.lang)}" data-book-theme="${defaultTheme}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(pageTitle)}</title>
  <link rel="stylesheet" href="assets/katex/katex.min.css" />
  <link rel="stylesheet" href="assets/marginalia.css" />
  <script>
    try {
      var saved = localStorage.getItem("marginalia-theme");
      if (saved === "light" || saved === "dark") {
        document.documentElement.setAttribute("data-book-theme", saved);
      }
    } catch (_) {}
  </script>
</head>
<body class="mg-standalone-body">
  <div class="mg-book-shell" data-book-theme="${defaultTheme}">
    <aside class="mg-sidebar">
      <div class="mg-sidebar-head">
        <a class="mg-book-link" href="index.html">${escapeHtml(cfg.title)}</a>
        <div class="mg-sidebar-actions">
          <button type="button" class="mg-theme-btn" id="mg-theme-toggle" aria-label="Toggle light or dark theme">Theme</button>
          <a class="mg-pdf-btn" href="${escapeHtml(cfg.slug)}.pdf" download>PDF</a>
          ${cfg.repo_url ? `<a class="mg-repo-btn" href="${escapeHtml(cfg.repo_url)}" target="_blank" rel="noopener">${escapeHtml(cfg.repo_label || "Repo")} ↗</a>` : ""}
          <button type="button" class="mg-theme-btn mg-mobile-toc-btn" id="mg-toc-toggle" aria-expanded="false" aria-controls="mg-sidebar-nav">${tocOpenLabel}</button>
        </div>
      </div>
      <nav id="mg-sidebar-nav" class="mg-sidebar-nav" aria-label="Book chapters"><ul class="mg-ch-list">${sidebarList}</ul></nav>
    </aside>
    <main class="mg-main">${bodyHtml}</main>
  </div>
  <script>
    (function () {
      var root = document.documentElement;
      var shell = document.querySelector(".mg-book-shell");
      var sidebar = document.querySelector(".mg-sidebar");
      var btn = document.getElementById("mg-theme-toggle");
      var tocBtn = document.getElementById("mg-toc-toggle");
      var tocNav = document.getElementById("mg-sidebar-nav");
      function apply(t) {
        root.setAttribute("data-book-theme", t);
        if (shell) shell.setAttribute("data-book-theme", t);
        if (btn) btn.textContent = t === "dark" ? "☀ Light" : "☾ Dark";
      }
      apply(root.getAttribute("data-book-theme") || "${defaultTheme}");
      if (btn) {
        btn.addEventListener("click", function () {
          var next = root.getAttribute("data-book-theme") === "dark" ? "light" : "dark";
          apply(next);
          try { localStorage.setItem("marginalia-theme", next); } catch (_) {}
        });
      }
      function setTocOpen(open) {
        if (!tocBtn || !tocNav) return;
        tocNav.classList.toggle("is-open", open);
        tocBtn.setAttribute("aria-expanded", open ? "true" : "false");
        tocBtn.textContent = open ? ${JSON.stringify(tocCloseLabel)} : ${JSON.stringify(tocOpenLabel)};
      }
      if (tocBtn && tocNav) {
        tocBtn.addEventListener("click", function () {
          setTocOpen(!tocNav.classList.contains("is-open"));
        });
        tocNav.addEventListener("click", function (e) {
          if (e.target && e.target.closest && e.target.closest("a")) {
            setTocOpen(false);
          }
        });
        document.addEventListener("keydown", function (e) {
          if (e.key === "Escape" && tocNav.classList.contains("is-open")) {
            setTocOpen(false);
          }
        });
        document.addEventListener("click", function (e) {
          if (tocNav.classList.contains("is-open") && sidebar && !sidebar.contains(e.target)) {
            setTocOpen(false);
          }
        });
      }
    })();
  </script>
</body>
</html>`;
}

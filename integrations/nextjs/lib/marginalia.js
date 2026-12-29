import fs from "fs";
import path from "path";

// Change this to match `site_route` in book.yml (e.g. "notes", "books", "docs").
export const MARGINALIA_ROUTE = "notes";

const BOOKS_DIR = path.join(process.cwd(), "content", MARGINALIA_ROUTE);
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

function resolveBasePath(html = "") {
  return html.replace(/\{\{BASE_PATH\}\}/g, BASE_PATH);
}

/** Return metadata for all exported Marginalia books, sorted newest-first. */
export function getAllMarginaliaBooks() {
  if (!fs.existsSync(BOOKS_DIR)) return [];
  const entries = fs.readdirSync(BOOKS_DIR, { withFileTypes: true });
  const books = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const jsonPath = path.join(BOOKS_DIR, entry.name, "book.json");
    if (!fs.existsSync(jsonPath)) continue;
    const data = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
    const notesDisplay = ["card", "row", "hidden"].includes(data.notesDisplay)
      ? data.notesDisplay
      : "card";
    const showInNotes = data.showInNotes !== false && notesDisplay !== "hidden";

    books.push({
      slug: data.slug || entry.name,
      title: data.title,
      subtitle: data.subtitle || "",
      authors: data.authors || [],
      institution: data.institution || "",
      year: data.year || "",
      date: data.date || "",
      course: data.course || "",
      excerpt: data.excerpt || data.subtitle || "",
      tags: data.tags || [],
      lang: data.lang || "en",
      repoUrl: data.repoUrl || null,
      repoLabel: data.repoLabel || "Repository",
      pdfFile: data.pdfFile || null,
      coverFile: data.coverFile || null,
      showInNotes,
      notesDisplay: showInNotes ? notesDisplay : "hidden",
      siteRoute: data.siteRoute || MARGINALIA_ROUTE,
      chapterCount: (data.chapters || []).filter((c) => c.kind === "chapter").length,
      appendixCount: (data.chapters || []).filter((c) => c.kind === "appendix").length,
      chapters: data.chapters || [],
    });
  }

  return books.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
}

export function getMarginaliaBook(slug) {
  const jsonPath = path.join(BOOKS_DIR, slug, "book.json");
  if (!fs.existsSync(jsonPath)) return null;
  const data = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
  const prefaceHtml = resolveBasePath(data.prefaceHtml || "");
  return {
    ...data,
    slug: data.slug || slug,
    siteRoute: data.siteRoute || MARGINALIA_ROUTE,
    prefaceHtml,
    frontpageIntroTitle:
      data.frontpageIntroTitle ||
      (String(data.lang || "en").toLowerCase().startsWith("it")
        ? "Introduzione"
        : "Introduction"),
    frontpageIntroHtml: resolveBasePath(data.frontpageIntroHtml || "") || prefaceHtml,
  };
}

export function getMarginaliaChapter(slug, chapterSlug) {
  const book = getMarginaliaBook(slug);
  if (!book) return null;
  const idx = (book.chapters || []).findIndex((c) => c.slug === chapterSlug);
  if (idx === -1) return null;
  const chapter = book.chapters[idx];
  const htmlPath = path.join(BOOKS_DIR, slug, "chapters", `${chapterSlug}.html`);
  if (!fs.existsSync(htmlPath)) return null;
  const rawHtml = fs.readFileSync(htmlPath, "utf8");

  return {
    book,
    chapter,
    contentHtml: resolveBasePath(rawHtml),
    prev: idx > 0 ? book.chapters[idx - 1] : null,
    next: idx + 1 < book.chapters.length ? book.chapters[idx + 1] : null,
  };
}

export function getAllMarginaliaChapterParams() {
  const params = [];
  for (const book of getAllMarginaliaBooks()) {
    for (const ch of book.chapters || []) {
      params.push({ slug: book.slug, chapter: ch.slug });
    }
  }
  return params;
}

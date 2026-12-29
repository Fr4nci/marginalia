#!/usr/bin/env node
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadBookConfig, fileToSlug } from "./config.js";
import { parseDocument } from "./parser.js";
import { parseTexDocument } from "./tex-parser.js";
import { buildIndex } from "./indexer.js";
import { parseBibFile, buildCitationLabels } from "./bibtex.js";
import { buildFigures } from "./figures.js";
import { buildPdf } from "./latex.js";
import { buildWebOutputs } from "./web.js";
import { exportToNextSite, removeFromNextSite } from "./export-site.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

function parseSourceFile(absPath, sourceDir = null) {
  const raw = fs.readFileSync(absPath, "utf8");
  const ext = path.extname(absPath).toLowerCase();
  return ext === ".tex" ? parseTexDocument(raw, { sourceDir }) : parseDocument(raw);
}

function parseFrontpageIntro(cfg) {
  if (!cfg.frontpage_intro || !cfg.frontpage_intro.trim()) return null;
  const raw = cfg.frontpage_intro.trim();
  const isSingleLine = !raw.includes("\n");
  if (isSingleLine) {
    const candidates = [
      path.resolve(cfg.sourceDir || rootDir, raw),
      path.resolve(rootDir, raw),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c) && fs.statSync(c).isFile()) {
        return {
          kind: "frontpage_intro",
          slug: "frontpage-intro",
          relPath: raw,
          ast: parseSourceFile(c, cfg.sourceDir || rootDir),
        };
      }
    }
  }
  return {
    kind: "frontpage_intro",
    slug: "frontpage-intro",
    relPath: null,
    ast: parseDocument(cfg.frontpage_intro),
  };
}

function parseAllUnits(cfg) {
  const units = [];
  const sourceDir = cfg.sourceDir || rootDir;
  if (cfg.preface) {
    const abs = path.resolve(sourceDir, cfg.preface);
    units.push({ kind: "preface", slug: fileToSlug(cfg.preface), relPath: cfg.preface, ast: parseSourceFile(abs, sourceDir) });
  }
  for (const rel of cfg.chapters) {
    const abs = path.resolve(sourceDir, rel);
    units.push({
      kind: "chapter",
      slug: fileToSlug(rel),
      relPath: rel,
      part: cfg.chapterParts?.[rel] || null,
      ast: parseSourceFile(abs, sourceDir),
    });
  }
  for (const rel of cfg.appendices) {
    const abs = path.resolve(sourceDir, rel);
    units.push({ kind: "appendix", slug: fileToSlug(rel), relPath: rel, ast: parseSourceFile(abs, sourceDir) });
  }
  return units;
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".pdf": "application/pdf",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".json": "application/json",
};

function startPreview(webDir, port = 4321) {
  if (!fs.existsSync(webDir)) {
    throw new Error(`No standalone build at ${webDir}. Run 'npm run build' first.`);
  }
  const server = http.createServer((req, res) => {
    const reqPath = (req.url || "/").split("?")[0];
    const rel = reqPath === "/" ? "index.html" : reqPath.replace(/^\/+/, "");
    const abs = path.join(webDir, rel);
    if (!abs.startsWith(webDir) || !fs.existsSync(abs) || fs.statSync(abs).isDirectory()) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    const ext = path.extname(abs).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
    fs.createReadStream(abs).pipe(res);
  });
  server.listen(port, "127.0.0.1", () => {
    console.log(`[preview] Serving ${webDir} at http://127.0.0.1:${port}/`);
  });
}

function main() {
  const cmd = process.argv[2] || "build";
  const arg = process.argv[3];

  if (cmd === "clean") {
    for (const d of ["build", "dist", ".cache"]) {
      fs.rmSync(path.join(rootDir, d), { recursive: true, force: true });
    }
    console.log("[clean] Removed build/, dist/, .cache/");
    return;
  }

  if (cmd === "remove-site") {
    const target = arg || process.env.MARGINALIA_SITE_DIR;
    if (!target) {
      console.error("Usage: npm run remove:site -- <path-to-site> [slug] [--route <route>]");
      process.exit(1);
    }
    const rest = process.argv.slice(4);
    let route = "notes";
    let explicitSlug = null;
    for (let i = 0; i < rest.length; i++) {
      if (rest[i] === "--route" && rest[i + 1]) {
        route = rest[++i];
      } else if (!explicitSlug) {
        explicitSlug = rest[i];
      }
    }
    const cfgForRemove = explicitSlug ? null : loadBookConfig(rootDir);
    const slug = explicitSlug || cfgForRemove.slug;
    if (cfgForRemove?.site_route && route === "notes") route = cfgForRemove.site_route;
    removeFromNextSite(slug, target, route);
    return;
  }

  const cfg = loadBookConfig(rootDir);

  if (cmd === "preview") {
    startPreview(path.join(rootDir, "dist", "web"), Number(arg) || 4321);
    return;
  }

  if (cmd === "export-site") {
    const target = arg || process.env.MARGINALIA_SITE_DIR;
    if (!target) {
      console.error("Usage: npm run export:site -- <path-to-site>");
      process.exit(1);
    }
    exportToNextSite(cfg, target);
    return;
  }

  const units = parseAllUnits(cfg);
  const index = buildIndex(units, cfg.lang);
  const frontpageIntroUnit = parseFrontpageIntro(cfg);
  if (frontpageIntroUnit) {
    // Initialize empty metadata maps so renderChapterHtml can render it cleanly
    frontpageIntroUnit.nodeNumbers = new WeakMap();
    frontpageIntroUnit.eqLineNumbers = new WeakMap();
    frontpageIntroUnit.headingIds = new WeakMap();
    frontpageIntroUnit.headingNumbers = new WeakMap();
    frontpageIntroUnit.chapterNumber = null;
  }
  const bibPath = cfg.bibliography
    ? path.resolve(cfg.sourceDir || rootDir, cfg.bibliography)
    : null;
  const bibEntries = bibPath && fs.existsSync(bibPath) ? parseBibFile(bibPath) : {};
  const bibLabels = buildCitationLabels(bibEntries, index.citationsOrder, cfg.cite_style);

  if (cmd === "pdf" || cmd === "build") {
    buildPdf(cfg, units, index);
  }

  if (cmd === "web" || cmd === "build") {
    const figOut = path.join(rootDir, "dist", "assets", "figures");
    const figUnits = frontpageIntroUnit ? [frontpageIntroUnit, ...units] : units;
    const figMap = buildFigures(rootDir, figUnits, figOut, cfg.sourceDir || rootDir, cfg.tikz_preamble || "");
    buildWebOutputs(cfg, units, index, bibEntries, bibLabels, figMap, frontpageIntroUnit);
  }

  if (!["build", "pdf", "web"].includes(cmd)) {
    console.error(`Unknown command: ${cmd}. Use build | pdf | web | preview | export-site | remove-site | clean`);
    process.exit(1);
  }
}

main();

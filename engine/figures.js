import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const SVG_MAX_BYTES = 1_500_000;

function sha256(str) {
  return crypto.createHash("sha256").update(str).digest("hex").slice(0, 16);
}

function buildStandaloneTikzTex(tikzCode, extraPreamble = "") {
  return `\\documentclass[11pt,tikz,border=2pt]{standalone}
\\usepackage[utf8]{inputenc}
\\usepackage[T1]{fontenc}
\\usepackage{marginalia-colors}
\\usepackage{mathpazo}
\\usepackage[scaled=0.92]{helvet}
\\usepackage{courier}
\\usepackage{amsmath,amsfonts,amssymb,mathtools,mathrsfs}
\\usepackage{bm}
\\usepackage{dsfont}
\\usepackage{xifthen}
\\usepackage{etoolbox}
\\usepackage{pgfplots}
\\usepackage{tikz-cd}
\\usepackage{tikz-3dplot}
\\pgfplotsset{compat=newest, colormap/violet}
\\usepgfplotslibrary{groupplots, fillbetween, polar}
\\usetikzlibrary{positioning, arrows, arrows.meta, shapes, shapes.geometric, calc, 3d, patterns, intersections, angles, quotes, matrix, decorations.pathmorphing, decorations.markings}
\\tdplotsetmaincoords{60}{110}
\\input{letterfonts}
\\input{macros}
${extraPreamble}
\\begin{document}
${tikzCode}
\\end{document}
`;
}

/**
 * Ensures every figure referenced by the book has a web-ready asset (SVG or PNG)
 * in `outFiguresDir` and returns a map `{ [srcKey]: fileName }`.
 */
export function buildFigures(rootDir, parsedUnits, outFiguresDir, sourceDir = rootDir, extraPreamble = "") {
  const cacheDir = path.join(rootDir, ".cache", "figures");
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.mkdirSync(outFiguresDir, { recursive: true });

  const latexDir = path.join(rootDir, "latex");
  const texInputs = `${latexDir}//:${sourceDir}//:${rootDir}//:`;
  const figMap = {};

  const collectRefs = (blocks) => {
    for (const node of blocks) {
      if (node.type === "div") {
        if (node.attrs.src) {
          processSrc(node.attrs.src);
        }
        collectRefs(node.children);
      } else if (node.type === "image" && node.src) {
        processSrc(node.src);
      } else if (node.type === "tikz_code") {
        processInlineTikz(node.content);
      } else if (node.type === "blockquote") {
        collectRefs(node.children);
      }
    }
  };

  const resolveExisting = (relSrc) => {
    const candidates = [
      path.resolve(sourceDir, relSrc),
      path.resolve(rootDir, relSrc),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) return c;
      // Allow extensionless \includegraphics{figures/foo}
      for (const ext of [".pdf", ".png", ".jpg", ".jpeg", ".svg", ".tikz"]) {
        if (fs.existsSync(c + ext)) return c + ext;
      }
    }
    return null;
  };

  const processSrc = (relSrc) => {
    if (figMap[relSrc]) return;
    if (/^https?:\/\//i.test(relSrc)) {
      figMap[relSrc] = relSrc;
      return;
    }
    const abs = resolveExisting(relSrc);
    if (!abs) {
      console.warn(`[figures] Warning: figure not found: ${relSrc}`);
      return;
    }
    const ext = path.extname(abs).toLowerCase();
    const base = path.basename(abs, ext);

    if (ext === ".tikz") {
      const tikzCode = fs.readFileSync(abs, "utf8");
      const hash = sha256(tikzCode + extraPreamble + fs.readFileSync(path.join(latexDir, "marginalia-colors.sty"), "utf8"));
      const outName = `${base}.svg`;
      const cachedSvg = path.join(cacheDir, `${base}-${hash}.svg`);
      if (!fs.existsSync(cachedSvg)) {
        compileTikzToSvg(tikzCode, base, cacheDir, cachedSvg, texInputs, extraPreamble);
      }
      fs.copyFileSync(cachedSvg, path.join(outFiguresDir, outName));
      figMap[relSrc] = outName;
    } else if (ext === ".pdf") {
      const buf = fs.readFileSync(abs);
      const hash = sha256(buf.toString("base64").slice(0, 4096) + buf.length);
      const cachedSvg = path.join(cacheDir, `${base}-${hash}.svg`);
      const cachedPng = path.join(cacheDir, `${base}-${hash}.png`);
      let usePng = false;
      if (!fs.existsSync(cachedSvg) && !fs.existsSync(cachedPng)) {
        execFileSync("pdftocairo", ["-svg", abs, cachedSvg], { stdio: "pipe" });
        if (fs.existsSync(cachedSvg) && fs.statSync(cachedSvg).size > SVG_MAX_BYTES) {
          fs.rmSync(cachedSvg);
          execFileSync("pdftocairo", ["-png", "-singlefile", "-r", "220", abs, cachedPng.replace(/\.png$/, "")], {
            stdio: "pipe",
          });
          usePng = true;
        }
      } else if (fs.existsSync(cachedPng)) {
        usePng = true;
      }
      const outName = usePng ? `${base}.png` : `${base}.svg`;
      fs.copyFileSync(usePng ? cachedPng : cachedSvg, path.join(outFiguresDir, outName));
      figMap[relSrc] = outName;
    } else {
      const outName = path.basename(abs);
      fs.copyFileSync(abs, path.join(outFiguresDir, outName));
      figMap[relSrc] = outName;
    }
  };

  const processInlineTikz = (code) => {
    const key = getInlineTikzKey(code);
    if (figMap[key]) return;
    const hash = sha256(code + extraPreamble);
    const outName = `tikz-${hash}.svg`;
    const cachedSvg = path.join(cacheDir, outName);
    if (!fs.existsSync(cachedSvg)) {
      compileTikzToSvg(code, `tikz-${hash}`, cacheDir, cachedSvg, texInputs, extraPreamble);
    }
    fs.copyFileSync(cachedSvg, path.join(outFiguresDir, outName));
    figMap[key] = outName;
  };

  for (const unit of parsedUnits) {
    collectRefs(unit.ast.blocks);
  }
  return figMap;
}

function compileTikzToSvg(tikzCode, baseName, cacheDir, destSvg, texInputs, extraPreamble = "") {
  const workDir = fs.mkdtempSync(path.join(cacheDir, "tmp-"));
  try {
    const texFile = path.join(workDir, `${baseName}.tex`);
    fs.writeFileSync(texFile, buildStandaloneTikzTex(tikzCode, extraPreamble), "utf8");
    execFileSync(
      "pdflatex",
      ["-interaction=nonstopmode", "-halt-on-error", `${baseName}.tex`],
      {
        cwd: workDir,
        env: { ...process.env, TEXINPUTS: texInputs },
        stdio: "pipe",
      }
    );
    const pdfFile = path.join(workDir, `${baseName}.pdf`);
    execFileSync("pdftocairo", ["-svg", pdfFile, destSvg], { stdio: "pipe" });
    console.log(`[figures] Compiled TikZ -> ${path.basename(destSvg)}`);
  } catch (err) {
    const logPath = path.join(workDir, `${baseName}.log`);
    const logTail = fs.existsSync(logPath)
      ? fs.readFileSync(logPath, "utf8").split("\n").slice(-30).join("\n")
      : err.message;
    throw new Error(`TikZ compilation failed for ${baseName}:\n${logTail}`);
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

export function getInlineTikzKey(code) {
  return `inline-tikz:${sha256(code)}`;
}

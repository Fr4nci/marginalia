import katex from "katex";
import { KATEX_MACROS, preprocessLatexForKatex } from "../latex/macros-katex.js";
import { tokenizeInline } from "./parser.js";
import { getDivKind, localizedLabel } from "./indexer.js";
import { getInlineTikzKey } from "./figures.js";

function escapeHtml(s = "") {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function resolveMathRefs(tex, labels) {
  if (!labels || (!tex.includes("\\ref{") && !tex.includes("\\eqref{"))) return tex;
  return tex
    .replace(/\\eqref\{([^}]+)\}/g, (match, key) => {
      const info = labels[key.trim()];
      return info ? `(${info.number})` : match;
    })
    .replace(/\\ref\{([^}]+)\}/g, (match, key) => {
      const info = labels[key.trim()];
      return info ? `${info.number}` : match;
    });
}

function renderMathKatex(tex, displayMode = false, context = "", labels = null) {
  const withRefs = resolveMathRefs(tex, labels);
  const cleaned = preprocessLatexForKatex(withRefs);
  try {
    return katex.renderToString(cleaned, {
      displayMode,
      macros: { ...KATEX_MACROS },
      throwOnError: true,
      strict: false,
      trust: false,
    });
  } catch (err) {
    console.warn(`[katex] Warning (${context}): ${err.message}`);
    return katex.renderToString(cleaned, {
      displayMode,
      macros: { ...KATEX_MACROS },
      throwOnError: false,
      strict: false,
      trust: false,
    });
  }
}

function stripLabelsAndNoNum(tex) {
  return tex
    .replace(/\\label\{[^}]+\}/g, "")
    .replace(/\\nonumber\b/g, "")
    .replace(/\\notag\b/g, "")
    .trim();
}

export function renderChapterHtml(unit, ctx) {
  const { index, bibLabels, figMap, assetPrefix, linkBuilder, refHrefBuilder, lang = "en" } = ctx;
  const usedFootnotes = [];
  const fnIndex = new Map();

  const registerFootnote = (id, text) => {
    if (fnIndex.has(id)) return fnIndex.get(id);
    const num = usedFootnotes.length + 1;
    fnIndex.set(id, num);
    usedFootnotes.push({ id, num, text });
    return num;
  };

  const renderInline = (text) => {
    const tokens = tokenizeInline(text);
    return tokens.map(renderToken).join("");
  };

  const renderToken = (tok) => {
    switch (tok.type) {
      case "text":
        return escapeHtml(tok.value)
          .replace(/---/g, "—")
          .replace(/--/g, "–")
          .replace(/``/g, "“")
          .replace(/''/g, "”");
      case "math":
        return renderMathKatex(tok.value, false, unit.slug, index.labels);
      case "code":
        return `<code>${escapeHtml(tok.value)}</code>`;
      case "strong":
        return `<strong>${tok.children.map(renderToken).join("")}</strong>`;
      case "em":
        return `<em>${tok.children.map(renderToken).join("")}</em>`;
      case "defi":
        return `<strong class="mg-defi">${escapeHtml(tok.value)}</strong>`;
      case "circled":
        return `<span class="mg-circled">${escapeHtml(tok.value)}</span>`;
      case "br":
        return `<br />`;
      case "link": {
        const isExt = /^https?:\/\//i.test(tok.href);
        const rel = isExt ? ` target="_blank" rel="noopener"` : "";
        return `<a href="${escapeHtml(tok.href)}"${rel}>${tok.children.map(renderToken).join("")}</a>`;
      }
      case "cite": {
        const parts = tok.keys.map((key) => {
          const lbl = bibLabels[key] || "?";
          const href = refHrefBuilder(key);
          return `<a class="mg-cite" href="${escapeHtml(href)}">${escapeHtml(lbl)}</a>`;
        });
        return `<span class="mg-cite-group">[${parts.join(", ")}]</span>`;
      }
      case "xref": {
        const info = index.labels[tok.target];
        if (!info) {
          console.warn(`[html] Unresolved reference \\${tok.style}{${tok.target}} in ${unit.slug}`);
          return `<span class="mg-xref mg-xref--missing">??</span>`;
        }
        const href = linkBuilder(info.chapterSlug, info.anchor);
        let text = info.number;
        if (tok.style === "eqref") text = `(${info.number})`;
        else if (tok.style === "autoref") text = `${info.type} ${info.number}`;
        return `<a class="mg-xref" href="${escapeHtml(href)}">${escapeHtml(text)}</a>`;
      }
      case "footnote_ref": {
        const body = unit.ast.footnotes[tok.id];
        if (!body) return "";
        const num = registerFootnote(tok.id, body);
        return `<sup class="mg-fn-ref"><a id="fnref-${num}" href="#fn-${num}">${num}</a></sup>`;
      }
      case "inline_footnote": {
        const id = `inline-${usedFootnotes.length + 1}`;
        const num = registerFootnote(id, tok.value);
        return `<sup class="mg-fn-ref"><a id="fnref-${num}" href="#fn-${num}">${num}</a></sup>`;
      }
      default:
        return "";
    }
  };

  const resolveFigUrl = (src) => {
    if (/^https?:\/\//i.test(src)) return src;
    const mapped = figMap[src];
    if (!mapped) return `${assetPrefix}/figures/${src}`;
    return `${assetPrefix}/figures/${mapped}`;
  };

  const renderBlocks = (blocks, opts = {}) => {
    const out = [];
    for (const node of blocks) {
      if (node.type === "part") continue;

      if (node.type === "heading") {
        if (node.level === 1 && opts.skipH1) continue;
        const id = unit.headingIds.get(node) || "section";
        const num = unit.headingNumbers.get(node);
        const numHtml = num
          ? `<span class="mg-sec-num">${escapeHtml(num)}</span>`
          : "";
        const tag = `h${Math.min(4, Math.max(2, node.level))}`;
        out.push(`<${tag} id="${escapeHtml(id)}">${numHtml}${renderInline(node.text)}</${tag}>`);
        continue;
      }

      if (node.type === "paragraph") {
        out.push(`<p>${renderInline(node.text)}</p>`);
        continue;
      }

      if (node.type === "hr") {
        out.push(`<hr class="mg-hr" />`);
        continue;
      }

      if (node.type === "blockquote") {
        out.push(`<blockquote class="mg-quote">${renderBlocks(node.children)}</blockquote>`);
        continue;
      }

      if (node.type === "list") {
        const tag = node.ordered ? "ol" : "ul";
        const styleClass = node.listStyle ? ` mg-list--${node.listStyle}` : "";
        const items = node.items
          .map((it) => {
            const head = it.text ? renderInline(it.text) : "";
            const tail = it.children?.length ? renderBlocks(it.children) : "";
            if (it.noMarker) {
              return `<li class="mg-li--plain">${head}${tail}</li>`;
            }
            if (it.customLabel) {
              return `<li class="mg-li--custom"><span class="mg-li-label">${renderInline(it.customLabel)}</span> ${head}${tail}</li>`;
            }
            return `<li>${head}${tail}</li>`;
          })
          .join("");
        out.push(`<${tag} class="mg-list${styleClass}">${items}</${tag}>`);
        continue;
      }

      if (node.type === "math_display") {
        const lineInfos = unit.eqLineNumbers.get(node) || [];
        if (node.env === "display" || node.env === "equation*") {
          const mathHtml = renderMathKatex(stripLabelsAndNoNum(node.content), true, unit.slug, index.labels);
          out.push(`<div class="mg-eq-block">${mathHtml}</div>`);
        } else if (node.env === "equation") {
          const info = lineInfos[0];
          const hasCustomTag = /\\tag\*?\{/.test(node.content);
          const numTag = !hasCustomTag && info?.number ? ` \\tag{${info.number}}` : "";
          const idAttr = info?.label ? ` id="${escapeHtml(info.label)}"` : "";
          const mathHtml = renderMathKatex(
            stripLabelsAndNoNum(node.content) + numTag,
            true,
            unit.slug,
            index.labels
          );
          out.push(`<div class="mg-eq-block"${idAttr}>${mathHtml}</div>`);
        } else if (
          node.env === "align" ||
          node.env === "flalign" ||
          node.env === "gather" ||
          node.env === "multline"
        ) {
          const anchors = lineInfos
            .filter((li) => li.label)
            .map((li) => `<span id="${escapeHtml(li.label)}" class="mg-eq-anchor"></span>`)
            .join("");
          const rebuiltLines = lineInfos.map((li) => {
            const clean = stripLabelsAndNoNum(li.raw);
            if (li.hasCustomTag) return clean;
            return li.number ? `${clean} \\tag{${li.number}}` : `${clean} \\notag`;
          });
          const katexEnv =
            node.env === "flalign"
              ? "align"
              : node.env === "multline"
                ? "gather"
                : node.env;
          const tex = `\\begin{${katexEnv}}\n${rebuiltLines.join(" \\\\\n")}\n\\end{${katexEnv}}`;
          const mathHtml = renderMathKatex(tex, true, `${unit.slug}:${katexEnv}`, index.labels);
          out.push(`<div class="mg-eq-block">${anchors}${mathHtml}</div>`);
        } else {
          // align*, flalign*, gather*, multline*
          const katexEnv =
            node.env === "flalign*"
              ? "align*"
              : node.env === "multline*"
                ? "gather*"
                : node.env;
          const tex = `\\begin{${katexEnv}}\n${stripLabelsAndNoNum(node.content)}\n\\end{${katexEnv}}`;
          const mathHtml = renderMathKatex(tex, true, unit.slug, index.labels);
          out.push(`<div class="mg-eq-block">${mathHtml}</div>`);
        }
        continue;
      }

      if (node.type === "code") {
        const numInfo = unit.nodeNumbers.get(node);
        const idAttr = numInfo?.anchor
          ? ` id="${escapeHtml(numInfo.anchor)}"`
          : node.attrs.id
            ? ` id="${escapeHtml(node.attrs.id)}"`
            : "";
        const prefix = numInfo
          ? `<strong>${escapeHtml(numInfo.label)} ${escapeHtml(numInfo.number)}:</strong> `
          : "";
        const cap = node.attrs.caption || numInfo
          ? `<figcaption class="mg-code-caption">${prefix}${node.attrs.caption ? renderInline(node.attrs.caption) : ""}</figcaption>`
          : "";
        const langAttr = node.lang ? ` data-lang="${escapeHtml(node.lang)}"` : "";
        out.push(
          `<figure class="mg-code-wrap"${idAttr}><pre class="mg-code"${langAttr}><code>${escapeHtml(node.content)}</code></pre>${cap}</figure>`
        );
        continue;
      }

      if (node.type === "tikz_code") {
        const key = getInlineTikzKey(node.content);
        const mapped = figMap[key];
        if (mapped) {
          const surfaceHtml = `<div class="mg-figure-surface"><img src="${escapeHtml(`${assetPrefix}/figures/${mapped}`)}" alt="TikZ diagram" loading="lazy" /></div>`;
          out.push(
            opts.unwrapFigure ? surfaceHtml : `<figure class="mg-figure">${surfaceHtml}</figure>`
          );
        }
        continue;
      }

      if (node.type === "image") {
        const url = resolveFigUrl(node.src);
        const isSvg = /\.svg(\?|$)/i.test(url);
        const surfaceClass = isSvg ? "mg-figure-surface" : "mg-figure-media";
        const widthStyle = node.attrs.width ? ` style="max-width:${escapeHtml(node.attrs.width)}"` : "";
        const cap = node.alt ? `<figcaption>${renderInline(node.alt)}</figcaption>` : "";
        out.push(
          `<figure class="mg-figure"><div class="${surfaceClass}"${widthStyle}><img src="${escapeHtml(url)}" alt="${escapeHtml(node.alt)}" loading="lazy" /></div>${cap}</figure>`
        );
        continue;
      }

      if (node.type === "table") {
        out.push(renderTableHtml(node));
        continue;
      }

      if (node.type === "div") {
        const kind = getDivKind(node.attrs, lang);

        if (kind?.role === "box") {
          const title = node.attrs.title
            ? `${kind.label}: ${renderInline(node.attrs.title)}`
            : kind.label;
          out.push(
            `<aside class="mg-box mg-box--${kind.key}">` +
              `<div class="mg-box-title">${title}</div>` +
              `<div class="mg-box-body">${renderBlocks(node.children)}</div>` +
            `</aside>`
          );
          continue;
        }

        if (kind?.role === "thm") {
          const numInfo = unit.nodeNumbers.get(node);
          const idAttr = numInfo?.anchor
            ? ` id="${escapeHtml(numInfo.anchor)}"`
            : node.attrs.id
              ? ` id="${escapeHtml(node.attrs.id)}"`
              : "";
          const labelText = numInfo
            ? `${kind.label} ${numInfo.number}`
            : kind.label;
          const titleSuffix = node.attrs.title
            ? ` <span class="mg-thm-title">(${renderInline(node.attrs.title)})</span>`
            : "";
          const isRemark = kind.key === "remark";
          const headClass = isRemark ? "mg-thm-head mg-thm-head--remark" : "mg-thm-head";
          out.push(
            `<section class="mg-thm mg-thm--${kind.key}"${idAttr}>` +
              `<div class="${headClass}"><span class="mg-thm-label">${labelText}</span>${titleSuffix}</div>` +
              `<div class="mg-thm-body">${renderBlocks(node.children)}</div>` +
            `</section>`
          );
          continue;
        }

        if (kind?.role === "proof") {
          const label = node.attrs.title ? renderInline(node.attrs.title) : localizedLabel("proof", "Proof", lang);
          out.push(
            `<div class="mg-proof">` +
              `<span class="mg-proof-label">${label}.</span> ` +
              `<div class="mg-proof-body">${renderBlocks(node.children)}</div>` +
              `<span class="mg-qed" aria-label="End of proof">□</span>` +
            `</div>`
          );
          continue;
        }

        if (kind?.role === "solution") {
          out.push(
            `<details class="mg-solution">` +
              `<summary>${localizedLabel("solution", "Solution", lang)}</summary>` +
              `<div class="mg-solution-body">${renderBlocks(node.children)}</div>` +
            `</details>`
          );
          continue;
        }

        if (kind?.role === "marginstep") {
          const title = renderInline(node.attrs.title || "Note");
          out.push(
            `<aside class="mg-margin mg-marginstep">` +
              `<div class="mg-marginstep-title">${title}</div>` +
              `<div class="mg-marginstep-body">${renderBlocks(node.children)}</div>` +
            `</aside>`
          );
          continue;
        }

        if (kind?.role === "marginfig") {
          const idAttr = node.attrs.id ? ` id="${escapeHtml(node.attrs.id)}"` : "";
          const src = node.attrs.src || "";
          const url = src ? resolveFigUrl(src) : "";
          const isSvg = /\.svg(\?|$)/i.test(url);
          const surface = isSvg ? "mg-figure-surface" : "mg-figure-media";
          const imgHtml = src
            ? `<div class="${surface}"><img src="${escapeHtml(url)}" alt="${escapeHtml(node.attrs.caption || "Margin figure")}" loading="lazy" /></div>`
            : renderBlocks(node.children, { unwrapFigure: true });
          const cap = node.attrs.caption
            ? `<figcaption>${renderInline(node.attrs.caption)}</figcaption>`
            : "";
          out.push(
            `<figure class="mg-margin mg-marginfig"${idAttr}>${imgHtml}${cap}</figure>`
          );
          continue;
        }

        if (kind?.role === "figure") {
          const numInfo = unit.nodeNumbers.get(node);
          const idAttr = numInfo?.anchor ? ` id="${escapeHtml(numInfo.anchor)}"` : "";
          const src = node.attrs.src || "";
          const url = src ? resolveFigUrl(src) : "";
          const isSvg = /\.svg(\?|$)/i.test(url);
          const surface = isSvg ? "mg-figure-surface" : "mg-figure-media";
          const widthStyle = node.attrs.width ? ` style="max-width:${escapeHtml(node.attrs.width)}"` : "";
          const inner = src
            ? `<div class="${surface}"${widthStyle}><img src="${escapeHtml(url)}" alt="${escapeHtml(node.attrs.caption || "Figure")}" loading="lazy" /></div>`
            : renderBlocks(node.children, { unwrapFigure: true });
          const figWord = localizedLabel("figure", "Figure", lang);
          const prefix = numInfo ? `<strong>${figWord} ${numInfo.number}:</strong> ` : "";
          const cap = node.attrs.caption
            ? `<figcaption>${prefix}${renderInline(node.attrs.caption)}</figcaption>`
            : "";
          out.push(`<figure class="mg-figure"${idAttr}>${inner}${cap}</figure>`);
          continue;
        }

        if (kind?.role === "table") {
          const numInfo = unit.nodeNumbers.get(node);
          const idAttr = numInfo?.anchor ? ` id="${escapeHtml(numInfo.anchor)}"` : "";
          const tabWord = localizedLabel("table", "Table", lang);
          const prefix = numInfo ? `<strong>${tabWord} ${numInfo.number}:</strong> ` : "";
          const cap = node.attrs.caption
            ? `<figcaption class="mg-table-caption">${prefix}${renderInline(node.attrs.caption)}</figcaption>`
            : "";
          out.push(`<figure class="mg-table-wrap"${idAttr}>${cap}${renderBlocks(node.children)}</figure>`);
          continue;
        }

        if (kind?.role === "quote") {
          out.push(`<blockquote class="mg-quote">${renderBlocks(node.children)}</blockquote>`);
          continue;
        }

        out.push(`<div class="${escapeHtml((node.attrs.classes || []).join(" "))}">${renderBlocks(node.children)}</div>`);
      }
    }
    return out.join("\n");
  };

  const renderTableHtml = (node) => {
    const ths = node.header
      .map((cell, idx) => `<th style="text-align:${node.align[idx] || "left"}">${renderInline(cell)}</th>`)
      .join("");
    const trs = node.rows
      .map((row) => {
        const tds = row
          .map((cell, idx) => `<td style="text-align:${node.align[idx] || "left"}">${renderInline(cell)}</td>`)
          .join("");
        return `<tr>${tds}</tr>`;
      })
      .join("");
    return `<div class="mg-table-scroll"><table class="mg-table"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></div>`;
  };

  const bodyHtml = renderBlocks(unit.ast.blocks, { skipH1: true });
  let footnotesHtml = "";
  if (usedFootnotes.length > 0) {
    const items = usedFootnotes
      .map(
        (fn) =>
          `<li id="fn-${fn.num}">${renderInline(fn.text)} <a class="mg-fn-back" href="#fnref-${fn.num}" aria-label="Back to text">↩</a></li>`
      )
      .join("");
    footnotesHtml = `<section class="mg-footnotes" aria-label="Footnotes"><ol>${items}</ol></section>`;
  }

  return `${bodyHtml}\n${footnotesHtml}`.trim();
}

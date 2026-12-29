import { tokenizeInline, slugify } from "./parser.js";

export const THM_KINDS = {
  theorem: { label: "Theorem", env: "theorem", counter: "theorem" },
  proposition: { label: "Proposition", env: "prop", counter: "prop" },
  prop: { label: "Proposition", env: "prop", counter: "prop" },
  lemma: { label: "Lemma", env: "lemna", counter: "lemma" },
  lemna: { label: "Lemma", env: "lemna", counter: "lemma" },
  corollary: { label: "Corollary", env: "cor", counter: "cor" },
  cor: { label: "Corollary", env: "cor", counter: "cor" },
  definition: { label: "Definition", env: "definition", counter: "definition" },
  axiom: { label: "Axiom", env: "axiom", counter: "axiom" },
  example: { label: "Example", env: "example", counter: "example" },
  exercise: { label: "Exercise", env: "exercise", counter: "exercise" },
  remark: { label: "Remark", env: "remark", counter: null },
};

export const BOX_KINDS = {
  physicalmeaning: { label: "Physical meaning", env: "physicalmeaning" },
  watchout: { label: "Watch out", env: "watchout" },
  workedexample: { label: "Worked example", env: "workedexample" },
  goingfurther: { label: "Going further", env: "goingfurther" },
};

const LABELS_IT = {
  theorem: "Teorema",
  proposition: "Proposizione",
  prop: "Proposizione",
  lemma: "Lemma",
  lemna: "Lemma",
  corollary: "Corollario",
  cor: "Corollario",
  definition: "Definizione",
  axiom: "Assioma",
  example: "Esempio",
  exercise: "Esercizio",
  remark: "Osservazione",
  physicalmeaning: "Significato fisico",
  watchout: "Attenzione",
  workedexample: "Esempio svolto",
  goingfurther: "Approfondimento",
  proof: "Dimostrazione",
  solution: "Soluzione",
  figure: "Figura",
  table: "Tabella",
  listing: "Listato",
  chapter: "Capitolo",
  part: "Parte",
  appendix: "Appendice",
  section: "Sezione",
  equation: "Equazione",
};

function toRoman(num) {
  const table = [
    [1000, "M"], [900, "CM"], [500, "D"], [400, "CD"],
    [100, "C"], [90, "XC"], [50, "L"], [40, "XL"],
    [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"],
  ];
  let n = num;
  let out = "";
  for (const [val, sym] of table) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out || String(num);
}

export function localizedLabel(key, fallback, lang = "en") {
  if (String(lang).toLowerCase().startsWith("it") && LABELS_IT[key]) {
    return LABELS_IT[key];
  }
  return fallback;
}

export function getDivKind(attrs, lang = "en") {
  for (const cls of attrs.classes || []) {
    if (THM_KINDS[cls]) {
      return { role: "thm", key: cls, ...THM_KINDS[cls], label: localizedLabel(cls, THM_KINDS[cls].label, lang) };
    }
    if (BOX_KINDS[cls]) {
      return { role: "box", key: cls, ...BOX_KINDS[cls], label: localizedLabel(cls, BOX_KINDS[cls].label, lang) };
    }
    if (cls === "proof") return { role: "proof", key: cls };
    if (cls === "solution") return { role: "solution", key: cls };
    if (cls === "marginstep") return { role: "marginstep", key: cls };
    if (cls === "marginfig") return { role: "marginfig", key: cls };
    if (cls === "figure") return { role: "figure", key: cls };
    if (cls === "table") return { role: "table", key: cls };
    if (cls === "quote") return { role: "quote", key: cls };
  }
  return null;
}

/**
 * Splits a numbered align/gather environment into lines and computes
 * which lines receive equation numbers.
 */
export function splitMathLines(env, content) {
  if (
    !env.startsWith("align") &&
    !env.startsWith("flalign") &&
    !env.startsWith("gather") &&
    !env.startsWith("multline")
  ) {
    const labelMatch = content.match(/\\label\{([^}]+)\}/);
    return [
      {
        raw: content,
        numbered: !env.endsWith("*"),
        label: labelMatch ? labelMatch[1].trim() : null,
      },
    ];
  }
  // Split on \\ outside nested environments (e.g., cases, matrix, split, array)
  const parts = [];
  let cur = "";
  let depth = 0;
  for (let i = 0; i < content.length; i++) {
    if (content.startsWith("\\begin{", i)) {
      depth++;
      cur += "\\begin{";
      i += 6;
      continue;
    }
    if (content.startsWith("\\end{", i)) {
      depth = Math.max(0, depth - 1);
      cur += "\\end{";
      i += 4;
      continue;
    }
    if (depth === 0 && content[i] === "\\" && content[i + 1] === "\\") {
      parts.push(cur);
      cur = "";
      i++;
      continue;
    }
    cur += content[i];
  }
  if (cur.trim()) parts.push(cur);

  return parts.map((line) => {
    const noNum = /\\nonumber\b|\\notag\b/.test(line) || env.endsWith("*");
    const hasCustomTag = /\\tag\*?\{/.test(line);
    const lm = line.match(/\\label\{([^}]+)\}/);
    return {
      raw: line,
      numbered: !noNum && !hasCustomTag,
      hasCustomTag,
      label: lm ? lm[1].trim() : null,
    };
  });
}

/**
 * Pass 1: walks preface, chapters (1..N), and appendices (A..Z),
 * assigning exact Marginalia-compatible numbers and building the global label & citation index.
 */
export function buildIndex(parsedUnits, lang = "en") {
  const labels = {};
  const citationsSet = new Set();
  const citationsOrder = [];
  const solutions = [];
  const chaptersMeta = [];

  let partIdx = 0;
  let activePart = null;
  let lastPartKey = null;
  let chapterIdx = 0;
  let appendixIdx = 0;

  for (const unit of parsedUnits) {
    let chNum = null;
    if (unit.kind === "chapter") {
      chapterIdx++;
      chNum = String(chapterIdx);
    } else if (unit.kind === "appendix") {
      chNum = String.fromCharCode(65 + appendixIdx);
      appendixIdx++;
      activePart = null;
      lastPartKey = null;
    }
    unit.chapterNumber = chNum;

    // Resolve \part from book.yml / main.tex auto-discovery
    if (unit.kind === "chapter") {
      if (unit.part && unit.part.key !== lastPartKey) {
        lastPartKey = unit.part.key;
        const partNumber = unit.part.unnumbered ? null : toRoman(++partIdx);
        activePart = {
          key: unit.part.key,
          number: partNumber,
          title: unit.part.title,
          id: unit.part.id || null,
          unnumbered: Boolean(unit.part.unnumbered),
        };
        if (unit.part.id) {
          labels[unit.part.id] = {
            type: localizedLabel("part", "Part", lang),
            number: partNumber || unit.part.title,
            chapterSlug: unit.slug,
            chapterNum: chNum,
            title: unit.part.title,
            anchor: unit.slug,
          };
        }
      } else if (!unit.part) {
        // Check if the chapter file itself starts with a \part node
        const inlinePart = unit.ast.blocks.find((b) => b.type === "part");
        if (inlinePart) {
          const partNumber = inlinePart.unnumbered ? null : toRoman(++partIdx);
          const pKey = `inline-part-${partIdx}-${inlinePart.title}`;
          lastPartKey = pKey;
          activePart = {
            key: pKey,
            number: partNumber,
            title: inlinePart.title,
            id: inlinePart.id || null,
            unnumbered: Boolean(inlinePart.unnumbered),
          };
          if (inlinePart.id) {
            labels[inlinePart.id] = {
              type: localizedLabel("part", "Part", lang),
              number: partNumber || inlinePart.title,
              chapterSlug: unit.slug,
              chapterNum: chNum,
              title: inlinePart.title,
              anchor: unit.slug,
            };
          }
        }
      }
      unit.partInfo = activePart;
    } else {
      unit.partInfo = null;
    }

    const counters = {
      section: 0,
      subsection: 0,
      theorem: 0,
      prop: 0,
      definition: 0,
      cor: 0,
      lemma: 0,
      axiom: 0,
      example: 0,
      exercise: 0,
      equation: 0,
      figure: 0,
      table: 0,
      listing: 0,
    };

    const headings = [];
    unit.title = unit.slug;
    unit.nodeNumbers = new WeakMap();
    unit.eqLineNumbers = new WeakMap();
    unit.headingIds = new WeakMap();
    unit.headingNumbers = new WeakMap();

    const recordCitation = (key) => {
      if (!citationsSet.has(key)) {
        citationsSet.add(key);
        citationsOrder.push(key);
      }
    };

    const scanInline = (text) => {
      const tokens = tokenizeInline(text);
      for (const tok of tokens) {
        if (tok.type === "cite") {
          for (const k of tok.keys) recordCitation(k);
        } else if (tok.type === "inline_footnote") {
          scanInline(tok.value);
        } else if (tok.children) {
          for (const child of tok.children) {
            if (child.type === "cite") {
              for (const k of child.keys) recordCitation(k);
            }
          }
        }
      }
    };

    const walkBlocks = (blocks, inExercise = null) => {
      for (const node of blocks) {
        if (node.type === "heading") {
          const isH1 = node.level === 1;
          const id = node.attrs.id || slugify(node.text);
          unit.headingIds.set(node, id);

          if (isH1) {
            unit.title = node.text;
            if (chNum && !node.unnumbered) {
              unit.headingNumbers.set(node, chNum);
              if (node.attrs.id) {
                labels[node.attrs.id] = {
                  type: unit.kind === "appendix" ? "Appendix" : "Chapter",
                  number: chNum,
                  chapterSlug: unit.slug,
                  chapterNum: chNum,
                  title: node.text,
                  anchor: id,
                };
              }
            }
          } else if (node.level === 2) {
            let numStr = null;
            if (chNum && !node.unnumbered) {
              counters.section++;
              counters.subsection = 0;
              counters.theorem = 0;
              counters.prop = 0;
              counters.definition = 0;
              counters.cor = 0;
              counters.lemma = 0;
              numStr = `${chNum}.${counters.section}`;
              unit.headingNumbers.set(node, numStr);
            }
            if (node.attrs.id && numStr) {
              labels[node.attrs.id] = {
                type: "Section",
                number: numStr,
                chapterSlug: unit.slug,
                chapterNum: chNum,
                title: node.text,
                anchor: id,
              };
            }
            headings.push({
              id,
              level: 2,
              number: numStr,
              text: node.text,
            });
          } else if (node.level === 3) {
            let numStr = null;
            if (chNum && !node.unnumbered) {
              counters.subsection++;
              numStr = `${chNum}.${counters.section}.${counters.subsection}`;
              unit.headingNumbers.set(node, numStr);
            }
            if (node.attrs.id && numStr) {
              labels[node.attrs.id] = {
                type: "Section",
                number: numStr,
                chapterSlug: unit.slug,
                chapterNum: chNum,
                title: node.text,
                anchor: id,
              };
            }
            headings.push({
              id,
              level: 3,
              number: numStr,
              text: node.text,
            });
          }
          scanInline(node.text);
          continue;
        }

        if (node.type === "paragraph") {
          scanInline(node.text);
          continue;
        }

        if (node.type === "list") {
          for (const item of node.items) {
            if (item.text) scanInline(item.text);
            if (item.children?.length) walkBlocks(item.children, inExercise);
          }
          continue;
        }

        if (node.type === "blockquote") {
          walkBlocks(node.children, inExercise);
          continue;
        }

        if (node.type === "table") {
          node.header.forEach(scanInline);
          node.rows.forEach((r) => r.forEach(scanInline));
          continue;
        }

        if (node.type === "code" && chNum && (node.attrs?.id || node.attrs?.caption)) {
          counters.listing++;
          const numStr = `${chNum}.${counters.listing}`;
          const anchor = node.attrs.id || `lst-${numStr.replace(/\./g, "-")}`;
          unit.nodeNumbers.set(node, {
            number: numStr,
            anchor,
            label: localizedLabel("listing", "Listing", lang),
          });
          if (node.attrs.id) {
            labels[node.attrs.id] = {
              type: localizedLabel("listing", "Listing", lang),
              number: numStr,
              chapterSlug: unit.slug,
              chapterNum: chNum,
              title: node.attrs.caption || "",
              anchor,
            };
          }
          if (node.attrs.caption) scanInline(node.attrs.caption);
          continue;
        }

        if (node.type === "math_display") {
          const lineInfos = splitMathLines(node.env, node.content);
          const assigned = lineInfos.map((li) => {
            if (!li.numbered || !chNum) return { ...li, number: null };
            counters.equation++;
            const num = `${chNum}.${counters.equation}`;
            if (li.label) {
              labels[li.label] = {
                type: "Equation",
                number: num,
                chapterSlug: unit.slug,
                chapterNum: chNum,
                title: "",
                anchor: li.label,
              };
            }
            return { ...li, number: num };
          });
          unit.eqLineNumbers.set(node, assigned);
          continue;
        }

        if (node.type === "div") {
          const kind = getDivKind(node.attrs, lang);
          if (kind?.role === "thm" && kind.counter && chNum) {
            let numStr = "";
            if (kind.counter === "theorem") {
              counters.theorem++;
              counters.cor = 0;
              counters.lemma = 0;
              numStr = `${chNum}.${counters.section}.${counters.theorem}`;
            } else if (kind.counter === "prop" || kind.counter === "definition") {
              counters[kind.counter]++;
              numStr = `${chNum}.${counters.section}.${counters[kind.counter]}`;
            } else if (kind.counter === "cor" || kind.counter === "lemma") {
              counters[kind.counter]++;
              numStr = `${chNum}.${counters.section}.${counters.theorem}.${counters[kind.counter]}`;
            } else {
              // axiom, example, exercise reset per chapter
              counters[kind.counter]++;
              numStr = `${chNum}.${counters[kind.counter]}`;
            }
            const anchor = node.attrs.id || `${kind.key}-${numStr.replace(/\./g, "-")}`;
            unit.nodeNumbers.set(node, { number: numStr, anchor, label: kind.label });
            if (node.attrs.id) {
              labels[node.attrs.id] = {
                type: kind.label,
                number: numStr,
                chapterSlug: unit.slug,
                chapterNum: chNum,
                title: node.attrs.title || "",
                anchor,
              };
            }
            if (kind.key === "exercise") {
              walkBlocks(node.children, { id: anchor, number: numStr, chapterTitle: unit.title, chapterSlug: unit.slug, chapterNum: chNum });
              continue;
            }
          } else if (kind?.role === "solution" && inExercise) {
            solutions.push({
              exerciseId: inExercise.id,
              number: inExercise.number,
              chapterTitle: inExercise.chapterTitle,
              chapterSlug: inExercise.chapterSlug,
              chapterNum: inExercise.chapterNum,
              children: node.children,
            });
          } else if (kind?.role === "figure" && chNum) {
            counters.figure++;
            const numStr = `${chNum}.${counters.figure}`;
            const anchor = node.attrs.id || `fig-${numStr.replace(/\./g, "-")}`;
            unit.nodeNumbers.set(node, { number: numStr, anchor, label: "Figure" });
            if (node.attrs.id) {
              labels[node.attrs.id] = {
                type: "Figure",
                number: numStr,
                chapterSlug: unit.slug,
                chapterNum: chNum,
                title: node.attrs.caption || "",
                anchor,
              };
            }
          } else if (kind?.role === "marginfig" && node.attrs.id) {
            labels[node.attrs.id] = {
              type: "Figure",
              number: chNum ? `${chNum}` : "",
              chapterSlug: unit.slug,
              chapterNum: chNum,
              title: node.attrs.caption || "",
              anchor: node.attrs.id,
            };
          } else if (kind?.role === "table" && chNum) {
            counters.table++;
            const numStr = `${chNum}.${counters.table}`;
            const anchor = node.attrs.id || `tab-${numStr.replace(/\./g, "-")}`;
            unit.nodeNumbers.set(node, { number: numStr, anchor, label: "Table" });
            if (node.attrs.id) {
              labels[node.attrs.id] = {
                type: "Table",
                number: numStr,
                chapterSlug: unit.slug,
                chapterNum: chNum,
                title: node.attrs.caption || "",
                anchor,
              };
            }
          } else if (kind?.role === "marginstep") {
            if (node.attrs.title) scanInline(node.attrs.title);
          }

          if (node.attrs.caption) scanInline(node.attrs.caption);
          walkBlocks(node.children, inExercise);
        }
      }
    };

    walkBlocks(unit.ast.blocks);
    // Also scan footnote bodies for citations
    for (const fnText of Object.values(unit.ast.footnotes)) {
      scanInline(fnText);
    }

    chaptersMeta.push({
      slug: unit.slug,
      kind: unit.kind,
      number: chNum,
      title: unit.title,
      part: unit.partInfo || null,
      headings,
    });
  }

  return { labels, citationsOrder, solutions, chaptersMeta };
}

import fs from "node:fs";

const LATEX_ACCENTS = {
  '\\"a': "ä", '\\"e': "ë", '\\"i': "ï", '\\"o': "ö", '\\"u': "ü",
  '\\"A': "Ä", '\\"E': "Ë", '\\"I': "Ï", '\\"O': "Ö", '\\"U': "Ü",
  "\\'a": "á", "\\'e": "é", "\\'i": "í", "\\'o": "ó", "\\'u": "ú",
  "\\'A": "Á", "\\'E": "É", "\\'I": "Í", "\\'O": "Ó", "\\'U": "Ú",
  "\\`a": "à", "\\`e": "è", "\\`i": "ì", "\\`o": "ò", "\\`u": "ù",
  "\\^a": "â", "\\^e": "ê", "\\^i": "î", "\\^o": "ô", "\\^u": "û",
  "\\~n": "ñ", "\\~a": "ã", "\\~o": "õ", "\\c{c}": "ç", "\\c{C}": "Ç",
};

export function cleanBibText(str = "") {
  let s = str.replace(/\s+/g, " ").trim();
  for (const [k, v] of Object.entries(LATEX_ACCENTS)) {
    s = s.split(k).join(v);
    s = s.split(`{${k}}`).join(v);
  }
  // Remove outer grouping braces while keeping content
  s = s.replace(/[{}]/g, "");
  s = s.replace(/--/g, "–");
  s = s.replace(/\\&/g, "&");
  s = s.replace(/\\_/g, "_");
  return s.trim();
}

export function parseBibFile(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return {};
  const text = fs.readFileSync(filePath, "utf8");
  const entries = {};
  let i = 0;

  while (i < text.length) {
    const at = text.indexOf("@", i);
    if (at === -1) break;
    let p = at + 1;
    while (p < text.length && /[a-zA-Z]/.test(text[p])) p++;
    const type = text.slice(at + 1, p).toLowerCase();
    while (p < text.length && /\s/.test(text[p])) p++;
    if (text[p] !== "{" && text[p] !== "(") {
      i = p;
      continue;
    }
    const openChar = text[p];
    const closeChar = openChar === "{" ? "}" : ")";
    let depth = 1;
    const bodyStart = p + 1;
    p++;
    while (p < text.length && depth > 0) {
      if (text[p] === openChar) depth++;
      else if (text[p] === closeChar) depth--;
      p++;
    }
    const body = text.slice(bodyStart, p - 1);
    i = p;

    if (type === "comment" || type === "preamble" || type === "string") continue;

    const commaIdx = body.indexOf(",");
    if (commaIdx === -1) continue;
    const key = body.slice(0, commaIdx).trim();
    const rest = body.slice(commaIdx + 1);
    const fields = parseBibFields(rest);
    entries[key] = { key, type, fields };
  }
  return entries;
}

function parseBibFields(str) {
  const fields = {};
  let i = 0;
  while (i < str.length) {
    while (i < str.length && /[\s,]/.test(str[i])) i++;
    if (i >= str.length) break;
    const nameStart = i;
    while (i < str.length && /[a-zA-Z0-9_-]/.test(str[i])) i++;
    const name = str.slice(nameStart, i).toLowerCase();
    while (i < str.length && /\s/.test(str[i])) i++;
    if (str[i] !== "=") continue;
    i++;
    while (i < str.length && /\s/.test(str[i])) i++;
    let value = "";
    if (str[i] === "{") {
      let depth = 1;
      i++;
      const start = i;
      while (i < str.length && depth > 0) {
        if (str[i] === "{") depth++;
        else if (str[i] === "}") depth--;
        i++;
      }
      value = str.slice(start, i - 1);
    } else if (str[i] === '"') {
      i++;
      const start = i;
      while (i < str.length) {
        if (str[i] === '"' && str[i - 1] !== "\\") break;
        i++;
      }
      value = str.slice(start, i);
      i++;
    } else {
      const start = i;
      while (i < str.length && str[i] !== ",") i++;
      value = str.slice(start, i).trim();
    }
    if (name) fields[name] = value;
  }
  return fields;
}

function formatAuthors(raw = "") {
  const cleaned = cleanBibText(raw);
  if (!cleaned) return "";
  const authors = cleaned.split(/\s+and\s+/i).map((a) => {
    const t = a.trim();
    if (t.includes(",")) {
      const [last, first] = t.split(",").map((s) => s.trim());
      return first ? `${first} ${last}` : last;
    }
    return t;
  });
  if (authors.length === 1) return authors[0];
  if (authors.length === 2) return `${authors[0]} and ${authors[1]}`;
  return `${authors.slice(0, -1).join(", ")}, and ${authors[authors.length - 1]}`;
}

function getPrimaryLastName(raw = "") {
  const cleaned = cleanBibText(raw);
  const first = cleaned.split(/\s+and\s+/i)[0]?.trim() || "";
  if (first.includes(",")) return first.split(",")[0].trim();
  const parts = first.split(/\s+/);
  return parts[parts.length - 1] || first;
}

function computeAlphaBase(entry) {
  const rawAuthors = cleanBibText(entry.fields.author || entry.fields.editor || "Ref");
  const list = rawAuthors.split(/\s+and\s+/i).map((a) => a.trim()).filter(Boolean);
  let letters = "";
  if (list.length === 1) {
    const last = getPrimaryLastName(list[0]).replace(/[^A-Za-z]/g, "");
    letters = (last.slice(0, 3) || "Ref");
  } else {
    letters = list
      .slice(0, 4)
      .map((a) => getPrimaryLastName(a).replace(/[^A-Za-z]/g, "")[0] || "")
      .join("");
    if (list.length > 4) letters += "+";
  }
  const yearMatch = (entry.fields.year || "").match(/(\d{2})\s*$/);
  const yy = yearMatch ? yearMatch[1] : "";
  return `${letters}${yy}`;
}

export function buildCitationLabels(entries, citedKeys, style = "numeric") {
  const labels = {};
  if (style === "alphabetic") {
    const counts = {};
    for (const key of citedKeys) {
      const entry = entries[key];
      if (!entry) continue;
      const base = computeAlphaBase(entry);
      counts[base] = (counts[base] || 0) + 1;
      labels[key] = base;
    }
    const seen = {};
    for (const key of citedKeys) {
      const base = labels[key];
      if (!base) continue;
      if (counts[base] > 1) {
        const idx = seen[base] || 0;
        seen[base] = idx + 1;
        labels[key] = `${base}${String.fromCharCode(97 + idx)}`;
      }
    }
  } else {
    citedKeys.forEach((key, idx) => {
      labels[key] = String(idx + 1);
    });
  }
  return labels;
}

function escapeHtml(s = "") {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function formatBibEntryHtml(entry) {
  const f = entry.fields;
  const author = formatAuthors(f.author || f.editor || "");
  const title = cleanBibText(f.title || "");
  const year = cleanBibText(f.year || "").replace(/^c(\d)/, "$1");
  const journal = cleanBibText(f.journal || f.booktitle || "");
  const publisher = cleanBibText(f.publisher || "");
  const address = cleanBibText(f.address || "");
  const volume = cleanBibText(f.volume || "");
  const pages = cleanBibText(f.pages || "");
  const edition = cleanBibText(f.edition || "");
  const howpub = cleanBibText(f.howpublished || "");
  const doi = (f.doi || "").replace(/^https?:\/\/doi\.org\//i, "").trim();
  const url = (f.url || "").trim();

  const parts = [];
  if (author) parts.push(`${escapeHtml(author)}.`);
  if (title) {
    parts.push(
      entry.type === "article"
        ? `“${escapeHtml(title)}.”`
        : `<em>${escapeHtml(title)}</em>.`
    );
  }
  if (edition) parts.push(`${escapeHtml(edition)} ed.`);
  if (journal) {
    let j = `<em>${escapeHtml(journal)}</em>`;
    if (volume) j += ` <strong>${escapeHtml(volume)}</strong>`;
    if (pages) j += `, pp. ${escapeHtml(pages)}`;
    parts.push(`${j}.`);
  }
  if (howpub) parts.push(`${escapeHtml(howpub)}.`);
  if (publisher) {
    parts.push(
      address
        ? `${escapeHtml(publisher)}, ${escapeHtml(address)}.`
        : `${escapeHtml(publisher)}.`
    );
  }
  if (year) parts.push(`(${escapeHtml(year)}).`);
  if (doi) {
    parts.push(
      `<a href="https://doi.org/${escapeHtml(doi)}" target="_blank" rel="noopener">doi:${escapeHtml(doi)}</a>`
    );
  } else if (url) {
    parts.push(
      `<a href="${escapeHtml(url)}" target="_blank" rel="noopener">${escapeHtml(url)}</a>`
    );
  }
  return parts.join(" ");
}

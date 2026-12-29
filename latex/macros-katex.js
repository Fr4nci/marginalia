// KaTeX macro map & optional-arg preprocessor matching letterfonts.tex,
// macros.tex, and main.tex.

const LETTERS_UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const LETTERS_LOWER = "abcdefghijklmnopqrstuvwxyz".split("");

const letterMacros = {};
for (const L of LETTERS_UPPER) {
  letterMacros[`\\bb${L}`] = `\\mathbb{${L}}`;
  letterMacros[`\\mc${L}`] = `\\mathcal{${L}}`;
  letterMacros[`\\bm${L}`] = `\\boldsymbol{${L}}`;
  letterMacros[`\\s${L}`] = `\\mathscr{${L}}`;
  letterMacros[`\\mf${L}`] = `\\mathfrak{${L}}`;
}
for (const l of LETTERS_LOWER) {
  letterMacros[`\\bm${l}`] = `\\boldsymbol{${l}}`;
  letterMacros[`\\mf${l}`] = `\\mathfrak{${l}}`;
}

export const KATEX_MACROS = {
  ...letterMacros,

  // Lie / Fraktur shortcuts
  "\\kb": "\\mathfrak{b}",
  "\\kg": "\\mathfrak{g}",
  "\\kh": "\\mathfrak{h}",
  "\\kn": "\\mathfrak{n}",
  "\\ku": "\\mathfrak{u}",
  "\\kz": "\\mathfrak{z}",
  "\\km": "\\mathfrak{m}",
  "\\kp": "\\mathfrak{p}",
  "\\kq": "\\mathfrak{q}",
  "\\gl": "\\operatorname{\\mathfrak{gl}}",
  "\\sl": "\\operatorname{\\mathfrak{sl}}",
  "\\Ext": "\\operatorname{Ext}",
  "\\Tor": "\\operatorname{Tor}",

  // Script shortcuts
  "\\SA": "\\mathcal{A}",
  "\\SB": "\\mathcal{B}",
  "\\SC": "\\mathcal{C}",
  "\\SF": "\\mathcal{F}",
  "\\SG": "\\mathcal{G}",
  "\\SH": "\\mathcal{H}",
  "\\OO": "\\mathcal{O}",
  "\\SCA": "\\mathscr{A}",
  "\\SCB": "\\mathscr{B}",
  "\\SCC": "\\mathscr{C}",
  "\\SCD": "\\mathscr{D}",
  "\\SCE": "\\mathscr{E}",
  "\\SCF": "\\mathscr{F}",
  "\\SCG": "\\mathscr{G}",
  "\\SCH": "\\mathscr{H}",

  // Number sets (bare forms; optional [n] handled in preprocessLatexForKatex)
  "\\R": "\\mathbb{R}",
  "\\EE": "\\mathbb{E}",

  // Common Marginalia macros
  "\\id": "\\mathrm{id}",
  "\\taking": "\\xrightarrow{#1}",
  "\\inv": "^{-1}",
  "\\diam": "\\operatorname{diam}",
  "\\ord": "\\operatorname{ord}",
  "\\defeq": "\\overset{\\mathrm{def}}{=}",
  "\\dg": "^\\circ",
  "\\liff": "\\leftrightarrow",
  "\\lthen": "\\rightarrow",
  "\\opname": "\\operatorname",
  "\\surjto": "\\twoheadrightarrow",
  "\\injto": "\\hookrightarrow",
  "\\On": "\\mathrm{On}",
  "\\img": "\\operatorname{im}",
  "\\Img": "\\operatorname{Im}",
  "\\coker": "\\operatorname{coker}",
  "\\Coker": "\\operatorname{Coker}",
  "\\Ker": "\\operatorname{Ker}",
  "\\rank": "\\operatorname{rank}",
  "\\Spec": "\\operatorname{Spec}",
  "\\Tr": "\\operatorname{Tr}",
  "\\pr": "\\operatorname{pr}",
  "\\ext": "\\operatorname{ext}",
  "\\pred": "\\operatorname{pred}",
  "\\dom": "\\operatorname{dom}",
  "\\ran": "\\operatorname{ran}",
  "\\Hom": "\\operatorname{Hom}",
  "\\Mor": "\\operatorname{Mor}",
  "\\End": "\\operatorname{End}",
  "\\sign": "\\operatorname{sign}",
  "\\Aut": "\\operatorname{Aut}",
  "\\Inn": "\\operatorname{Inn}",
  "\\Syl": "\\operatorname{Syl}",
  "\\Gal": "\\operatorname{Gal}",
  "\\GL": "\\operatorname{GL}",
  "\\SL": "\\operatorname{SL}",
  "\\Div": "\\operatorname{div}",
  "\\Rot": "\\operatorname{rot}",
  "\\cis": "\\operatorname{cis}",
  "\\lcm": "\\operatorname*{lcm}",
  "\\argmin": "\\operatorname*{arg\\,min}",
  "\\argmax": "\\operatorname*{arg\\,max}",
  "\\eps": "\\epsilon",
  "\\veps": "\\varepsilon",
  "\\ol": "\\overline",
  "\\ul": "\\underline",
  "\\wt": "\\widetilde",
  "\\wh": "\\widehat",
  "\\half": "\\frac{1}{2}",
  "\\dang": "\\measuredangle",
  "\\ray": "\\overrightarrow{#1}",
  "\\seg": "\\overline{#1}",
  "\\cycsum": "\\sum_{\\mathrm{cyc}}",
  "\\symsum": "\\sum_{\\mathrm{sym}}",
  "\\cycprod": "\\prod_{\\mathrm{cyc}}",
  "\\symprod": "\\prod_{\\mathrm{sym}}",
  "\\del": "\\frac{\\partial #1}{\\partial #2}",
  "\\Del": "\\frac{\\partial^{#1} #2}{\\partial #3^{#1}}",
  "\\deld": "\\dfrac{\\partial #1}{\\partial #2}",
  "\\Deld": "\\dfrac{\\partial^{#1} #2}{\\partial #3^{#1}}",
  "\\lm": "\\lambda",
  "\\lt": "\\left",
  "\\rt": "\\right",
  "\\bs": "\\boldsymbol{#1}",
  "\\exs": "\\exists",
  "\\st": "\\strut",
  "\\dps": "\\displaystyle{#1}",
  "\\dcdot": "\\mathbin{\\cdot}",
  "\\Vec": "\\vec{#1}",

  // Custom macros from main.tex & preamble.tex
  "\\mean": "\\langle #1 \\rangle",
  "\\rbrackets": "\\left( #1 \\right)",
  "\\sbrackets": "\\left[ #1 \\right]",
  "\\cbrackets": "\\left\\{ #1 \\right\\}",
  "\\scalar": "\\vec{#1} \\cdot \\vec{#2}",
  "\\hamiltonian": "\\mathcal{H}",
  "\\abs": "\\left\\lvert #1 \\right\\rvert",
  "\\innerprod": "\\langle #1, #2 \\rangle",
  "\\mathds": "\\mathbb{#1}",
  "\\varprod": "\\operatorname*{\\times}",
  "\\sfrac": "{}^{#1}\\!/\\!_{#2}",
};

/**
 * Helper to read a balanced {group} starting at index pos.
 * Returns { content, end } or null if not starting with '{'.
 */
function readBraceGroup(str, pos) {
  while (pos < str.length && /\s/.test(str[pos])) pos++;
  if (str[pos] !== "{") return null;
  let depth = 0;
  const start = pos + 1;
  for (let i = pos; i < str.length; i++) {
    if (str[i] === "\\" && i + 1 < str.length) {
      i++;
      continue;
    }
    if (str[i] === "{") depth++;
    else if (str[i] === "}") {
      depth--;
      if (depth === 0) return { content: str.slice(start, i), end: i + 1 };
    }
  }
  return null;
}

function readBracketGroup(str, pos) {
  while (pos < str.length && /\s/.test(str[pos])) pos++;
  if (str[pos] !== "[") return null;
  let depth = 0;
  const start = pos + 1;
  for (let i = pos; i < str.length; i++) {
    if (str[i] === "\\" && i + 1 < str.length) {
      i++;
      continue;
    }
    if (str[i] === "[") depth++;
    else if (str[i] === "]") {
      depth--;
      if (depth === 0) return { content: str.slice(start, i), end: i + 1 };
    }
  }
  return null;
}

/**
 * Rewrites Marginalia macros with optional arguments (which KaTeX's macro table
 * cannot express directly) into standard LaTeX equivalents.
 */
export function preprocessLatexForKatex(input) {
  let tex = input;

  // \RR[n] -> \mathbb{R}^{n}, bare \RR -> \mathbb{R} (same for NN, ZZ, QQ, CC, PP, HH, FF)
  const sets = ["RR", "NN", "ZZ", "QQ", "CC", "PP", "HH", "FF"];
  for (const s of sets) {
    const ch = s[0];
    const reOpt = new RegExp(`\\\\${s}\\[([^\\]]+)\\]`, "g");
    tex = tex.replace(reOpt, (_, exp) => `\\mathbb{${ch}}^{${exp}}`);
    const reBare = new RegExp(`\\\\${s}(?![a-zA-Z])`, "g");
    tex = tex.replace(reBare, `\\mathbb{${ch}}`);
  }

  // \abs*{x} -> \left\lvert x \right\rvert
  tex = tex.replace(/\\abs\*/g, "\\abs");

  // \partialder[n]{a}{b} and \partialder{a}{b}
  tex = replaceCmdWithArgs(tex, "\\partialder", (opt, args) => {
    const [a, b] = args;
    if (opt && opt.trim()) {
      return `\\frac{\\partial^{${opt.trim()}} ${a}}{\\partial ${b}^{${opt.trim()}}}`;
    }
    return `\\frac{\\partial ${a}}{\\partial ${b}}`;
  }, 2);

  // \derinpoint[n]{a}{b}{c} and \derinpoint{a}{b}{c}
  tex = replaceCmdWithArgs(tex, "\\derinpoint", (opt, args) => {
    const [a, b, c] = args;
    if (opt && opt.trim()) {
      return `\\left.\\frac{\\partial^{${opt.trim()}} ${a}}{\\partial ${b}^{${opt.trim()}}}\\right|_{${c}}`;
    }
    return `\\left.\\frac{\\partial ${a}}{\\partial ${b}}\\right|_{${c}}`;
  }, 3);

  // \circled{n} -> boxed scriptstyle symbol (avoids KaTeX Unicode metrics warnings)
  tex = replaceCmdWithArgs(tex, "\\circled", (_opt, args) => {
    const n = args[0].trim();
    return `\\boxed{\\scriptstyle ${n}}`;
  }, 1);

  return tex;
}

function replaceCmdWithArgs(str, cmd, builder, numArgs) {
  let out = "";
  let i = 0;
  while (i < str.length) {
    const idx = str.indexOf(cmd, i);
    if (idx === -1) {
      out += str.slice(i);
      break;
    }
    // Ensure command boundary (next char is not a letter)
    const afterCmd = idx + cmd.length;
    if (afterCmd < str.length && /[a-zA-Z]/.test(str[afterCmd])) {
      out += str.slice(i, afterCmd);
      i = afterCmd;
      continue;
    }
    out += str.slice(i, idx);
    let pos = afterCmd;
    const optGroup = readBracketGroup(str, pos);
    let opt = null;
    if (optGroup) {
      opt = optGroup.content;
      pos = optGroup.end;
    }
    const args = [];
    let ok = true;
    for (let a = 0; a < numArgs; a++) {
      const g = readBraceGroup(str, pos);
      if (!g) {
        ok = false;
        break;
      }
      args.push(g.content);
      pos = g.end;
    }
    if (ok) {
      const built = builder(opt, args);
      out += built;
      i = pos;
    } else {
      out += cmd;
      i = afterCmd;
    }
  }
  return out;
}

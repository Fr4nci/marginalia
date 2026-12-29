# Marginalia

**Marginalia** is a dual-output publishing template and Node.js + LaTeX build engine for lecture notes, textbooks, and technical writing, originally built to publish lecture notes on [my website](https://fr4nci-github-io.vercel.app/). From a single Markdown or existing `.tex` source, it compiles both a print-ready **LaTeX PDF** with generous outer margins for sidenotes and figures and a synchronized **web edition**—complete with build-time KaTeX math, SVG-rendered TikZ diagrams, cross-chapter references, collapsible exercise solutions, and a Dark/Light reader that works as a standalone static site or drops directly into Next.js and other frameworks.

> **Transparency note:** The LaTeX book class and visual design are hand-crafted; the **HTML/web framework, CSS reader theme, and Node.js build engine were built with AI**. See [Credits & Transparency](#credits--transparency) below.

Inspired by [`soucyj/quarto-livrejs`](https://github.com/soucyj/quarto-livrejs). Works equally well with **Markdown + LaTeX** sources *and* **existing `.tex` / PDF projects**.

---

## Features

| Feature | PDF (`latex/marginalia.cls`) | Web (`styles/marginalia.css`) |
| :--- | :--- | :--- |
| Parts, chapters, sections, appendices | `I`, `1`, `1.1`, `A`, `A.1` | Identical numbering & Part dividers |
| Equations (`equation`, `align`, `flalign`, `gather`, `multline`, `$$`) | Native LaTeX, per-chapter `(1.1)` | Build-time KaTeX, scrolling tags aligned right |
| Cross-references | `\ref`, `\eqref`, `\autoref` | Resolved across chapters (including inside math!) |
| Callout boxes | 4 `tcolorbox` styles (`physicalmeaning`, `watchout`, `workedexample`, `goingfurther`) | Matching ruled cards (Dark & Light) |
| Theorems, definitions, axioms, remarks | `amsthm` environments | Same numbering & localization (`en` / `it`) |
| Exercises & solutions | Gathered at end of book with bidirectional links | Collapsible `<details>` under each exercise |
| Code listings | `listings` (`lstlisting`, `\lstinputlisting`) | Styled monospace blocks with numbered captions & `%` preserved |
| Margin notes & margin figures | Real LaTeX marginpar (`marginfix`) | Tufte right gutter (`≥1440px`), inline below |
| TikZ, `tikzcd`, `tikz-3dplot` & PDF plots | Embedded directly | Compiled once (SHA-256 cached) to crisp SVG |
| Citations & bibliography | BibTeX (`unsrt` or `alpha`) | Matching numeric `[1]` or alphabetic `[Hua87]` |
| Themes & links | Print paper (Palatino / `mathpazo`) | **Dark** default + **Light** paper toggle, tags, optional repo button |

---

## Requirements

- **Node.js** ≥ 18
- **TeX Live** (or MacTeX / TinyTeX) with `pdflatex` (or `lualatex`) and `bibtex`
- **Poppler** (`pdftocairo`) — converts TikZ/PDF figures to SVG and PDF page 1 to `cover.png`

---

## Quick Start

The repository ships with a working demo book configured in `book.yml`, so you can build and preview it immediately:

```bash
npm install
npm run build                  # PDF + dist/web/ (offline) + dist/bundle/ (site integration)
npm run preview                # preview dist/web/ at http://127.0.0.1:4321
```

To reset `book.yml` back to a clean template at any time, copy `book.example.yml`:

```bash
cp book.example.yml book.yml
```

Other commands:

```bash
npm run build:pdf                                       # Only build PDF + cover
npm run build:web                                       # Only build SVGs, dist/web/, and dist/bundle/
npm run export:site -- /path/to/your-site               # Copy dist/bundle/ into content/<route>/<slug>/ & public/<route>/<slug>/
npm run remove:site -- /path/to/your-site [slug]        # Remove an exported book from a site
npm run clean                                           # Delete build/, dist/, and .cache/
```

> You can also set `MARGINALIA_SITE_DIR=/path/to/your-site` instead of passing the path each time.

---

## Project Layout

```text
marginalia/
├── book.yml                  # Active book config (pre-configured with the demo book)
├── book.example.yml          # Clean starter config template
├── LICENSE                   # MIT License
├── references.bib            # Demo BibTeX bibliography
├── latex/
│   ├── marginalia-colors.sty # Shared palette for PDF boxes and TikZ diagrams
│   ├── marginalia.cls        # LaTeX book class (Palatino, wide margin, tcolorbox, listings)
│   ├── letterfonts.tex       # Blackboard / cal / frak / script font shortcuts
│   ├── macros.tex            # Math macros for PDF and standalone TikZ compilation
│   └── macros-katex.js       # Equivalent KaTeX macro map + optional-argument preprocessor
├── engine/                   # Node.js parser, indexer, SVG builder, LaTeX & HTML emitters
├── styles/marginalia.css     # Self-contained Dark/Light theme + Tufte margin layout (zero Tailwind)
├── integrations/nextjs/      # Drop-in Next.js App Router adapter (copy into any Next.js site)
├── figures/                  # Images, vector PDFs, and figures/tikz/*.tikz
└── chapters/                 # .md or .tex source files
```

---

## Configuration Reference (`book.yml`)

### Frontpage intro, dedication, companion repository & TikZ preamble

```yaml
dedication: |                                             # Single string, multi-line block (|), or YAML list
  To all beloved ones.
  With gratitude.

repo_url: "https://github.com/username/your-notes-code"   # Optional: notebooks, scripts, datasets
repo_label: "GitHub"                                      # Button label (default: "Repository")

frontpage_intro_title: "About these notes"                # Optional custom heading
frontpage_intro: |                                        # Inline Markdown OR path to a .md/.tex file
  Welcome to the **web edition**. See the repository above for companion
  Python scripts and Jupyter notebooks.

tikz_preamble: |                                          # Optional extra lines for standalone TikZ -> SVG
  \usepackage{circuitikz}
  \tikzset{mybox/.style={draw, rounded corners}}
```

- When `frontpage_intro` is set, it appears **only on the web cover page** without changing your PDF `preface:`.
- If omitted, the web cover falls back to `preface:` (if present).

### Grouping chapters into Parts (`\part`)

```yaml
chapters:
  - part: "Foundations"
    id: "part:foundations"     # Optional, enables \ref{part:foundations}
    chapters:
      - "chapters/01-thermodynamics.md"
      - "chapters/02-statistical-ensembles.md"
  - part: "Advanced Topics"
    chapters:
      - "chapters/03-renormalization.md"
```

When using `latex_main` auto-discovery, `\part{...}` (or `\part*{...}`) directives inside `main.tex` are detected automatically and rendered in the sidebar, cover TOC, and chapter headers (`Part I · ...` / `Parte I · ...` for `lang: "it"`).

---

## Authoring in Markdown + LaTeX

- **Callout boxes**: `::: {.physicalmeaning title="..."} ... :::` (also `.watchout`, `.workedexample`, `.goingfurther`)
- **Theorems & proofs**: `.theorem`, `.proposition`/`.prop`, `.lemma`/`.lemna`, `.corollary`/`.cor`, `.definition`, `.axiom`, `.example`, `.remark`, `.proof`
- **Exercises & collapsible solutions**: `:::: {.exercise #ex:1}` containing `::: {.solution} ... :::`
- **Margin notes & figures**: `::: {.marginstep title="..."}` and `::: {.marginfig #fig:... src="..."}`
- **Code blocks**: ```` ```{.python #lst:demo caption="My snippet."} ````
- **Equations, refs & citations**: `equation`/`align`/`flalign`/`gather`/`multline`, `\ref{...}`, `\eqref{...}`, `\cite{...}`, `[@key]`
- **Formatting helpers**: `\circled{...}` (also in `enumerate` labels), `\\` line breaks, `\part`

---

## Using an Existing LaTeX / PDF Project

You do **not** need to rewrite an existing LaTeX book in Markdown:

```yaml
slug: my-book
title: "My Lecture Notes"
lang: "en"                                  # "en" or "it" (localizes theorem/box/listing labels)
latex_dir: "/path/to/your/latex-project"    # base folder for chapters, figures, cover & .bib
latex_main: "main.tex"                      # auto-discovers \part, \include/\input & \appendix
prebuilt_pdf: "main.pdf"                    # optional: reuse compiled PDF instead of recompiling
cover: "figures/cover.png"                  # resolved inside latex_dir first; omit to use PDF page 1
bibliography: "bibliography.bib"
```

Supported LaTeX constructs in `.tex` chapters:
- `\part[*]`, `\chapter[*]`, `\section[*]`, `\subsection[*]`, `\subsubsection[*]` + `\label{...}`
- `physicalmeaning`, `watchout`, `workedexample`, `goingfurther`
- `theorem`, `prop`/`proposition`, `cor`/`corollary`, `lemna`/`lemma`, `definition`, `axiom`, `example`, `exercise`, `remark`, `proof`, `quote`
- `\marginstep{title}{body}`, `\marginfig[label]{graphic-or-tikz}{caption}`
- `equation[*]`, `align[*]`, `flalign[*]`, `gather[*]`, `multline[*]`, `$$...$$`, `\[...\]`, custom `\tag{...}`, `\ref`/`\eqref` inside math
- `figure` (`\includegraphics` or inline `tikzpicture`), standalone `tikzcd`, `tikz-3dplot` (`\tdplotsetmaincoords`), `table` + `tabular`/`booktabs`
- **`lstlisting`**, **`\lstinputlisting[options]{file}`**, and **`verbatim`** (`%` inside code is preserved; `language`, `caption`, and `label` are parsed and numbered per chapter!)
- `itemize`, `enumerate` (including `\circled`, `\alph*`, `\roman*`, and custom `\item[...]`), `center`/`minipage`/`flushright`, `\textbf`, `\emph`, `\textit`, `\texttt`, `\href`, `\url`, `\cite`, `\ref`, `\eqref`, `\autoref`, `\footnote`, `\\` / `\\[...]` / `\newline`
- Print-only layout commands (e.g. `\pagestyle`, `\thispagestyle`, `\markboth`, `\newpage`, `\itshape`) are automatically stripped from the web output

---

## Integrating Into Any Existing Site

Marginalia produces **two** independent web outputs so you can embed it anywhere:

### 1. Standalone static site (`dist/web/`) — zero framework needed
`dist/web/` is a 100% self-contained static site (including local KaTeX CSS/fonts, SVG figures, Light/Dark toggle, and PDF). Drop it into:
- GitHub Pages, Netlify, Cloudflare Pages, or Nginx
- A subfolder like `/public/notes/my-book/` in **Astro, Hugo, Jekyll, Eleventy, or Next.js**

### 2. Drop-in Next.js App Router integration (`integrations/nextjs/`)
1. Copy the self-contained adapter files into your Next.js project (zero Tailwind required):
   ```bash
   cp styles/marginalia.css                              <site>/app/marginalia.css
   cp integrations/nextjs/lib/marginalia.js              <site>/lib/marginalia.js
   cp integrations/nextjs/components/MarginaliaReader.jsx <site>/components/MarginaliaReader.jsx
   cp -r integrations/nextjs/app/notes/*                 <site>/app/notes/
   ```
   *(If you use a different `site_route` like `"books"` or `"docs"`, update `MARGINALIA_ROUTE` in `lib/marginalia.js` and rename the folder under `app/`.)*
2. Import the stylesheets in your root layout (`app/layout.js` / `app/layout.tsx`):
   ```js
   import "katex/dist/katex.min.css";
   import "./marginalia.css";
   ```
3. Export your book into the site:
   ```bash
   npm run build
   npm run export:site -- /path/to/your-nextjs-site
   ```
   This writes `content/<site_route>/<slug>/` and `public/<site_route>/<slug>/`.
4. To remove a book later:
   ```bash
   npm run remove:site -- /path/to/your-nextjs-site <slug>
   ```
   (Or `rm -rf content/<site_route>/<slug> public/<site_route>/<slug>` and rebuild the site.)

#### Controlling visibility in your index page
`book.json` includes `showInNotes` and `notesDisplay` (`"card"` | `"row"` | `"hidden"`), driven by `book.yml`:
```yaml
show_in_notes: true
notes_display: "card"   # "card" | "row" | "hidden"
```
Use `getAllMarginaliaBooks()` in your `/notes` (or `/books`) index page to render cards, rows, or hide entries while keeping direct URLs active.

### 3. Custom Node.js / Express / React / SvelteKit integration (`dist/bundle/`)
Any backend or frontend can consume the framework-agnostic bundle emitted to `dist/bundle/`:
- `dist/bundle/book.json` — metadata, `tags`, `repoUrl`, `frontpageIntroHtml`, `chapters[]` (with `part`, `number`, `title`, `headings[]`)
- `dist/bundle/chapters/<slug>.html` — pre-rendered semantic HTML + KaTeX math (`{{BASE_PATH}}` placeholder for asset URLs)
- `dist/bundle/assets/` — PDF, `cover.<ext>`, and SVG/PNG figures

---

## Customization

- **PDF palette & class**: edit `latex/marginalia-colors.sty` and `latex/marginalia.cls`.
- **Web colors & typography**: edit the `--sb-*` variables under `.mg-book-shell` (dark) and `[data-book-theme="light"]` (paper) in `styles/marginalia.css`.
- **Math macros**: add PDF/TikZ macros to `latex/macros.tex` and their KaTeX equivalents to `latex/macros-katex.js`.

---

## Troubleshooting

| Symptom | Fix |
| :--- | :--- |
| `pdftocairo not found` | Install Poppler (`sudo pacman -S poppler`, `sudo apt install poppler-utils`, or `brew install poppler`). |
| Leftover SVGs when switching books | Run `npm run clean` before building a different book in the same folder. |
| Cross-reference shows `??` on the web | Check that the target `\label{...}` or `#id` exists in an included chapter and rebuild. |
| KaTeX warning on a custom macro | Add it to `KATEX_MACROS` (or `preprocessLatexForKatex` for optional `[...]` args) in `latex/macros-katex.js`. |
| TikZ figure fails to compile | Add any extra package or `\tikzset` via `tikz_preamble:` in `book.yml` (or edit `buildStandaloneTikzTex` in `engine/figures.js`). `tikz-cd` and `tikz-3dplot` are already included by default. |
| Asset paths broken on a subpath deploy | Set `NEXT_PUBLIC_BASE_PATH=/your-repo` so `{{BASE_PATH}}` resolves cleanly. |

---

## Credits & Transparency

- **Inspiration:** [`soucyj/quarto-livrejs`](https://github.com/soucyj/quarto-livrejs).
- **LaTeX template:** The PDF layout (`latex/marginalia.cls`, `latex/marginalia-colors.sty`, and macro files) is based on a personal hand-crafted LaTeX lecture notes template.
- **HTML/Web framework & build engine:** The HTML output generator, CSS reader theme (`styles/marginalia.css`), Next.js integration adapter (`integrations/nextjs/`), and Node.js build engine (`engine/`) were **built with the assistance of AI**.

---

## License

Released under the [MIT License](LICENSE).
